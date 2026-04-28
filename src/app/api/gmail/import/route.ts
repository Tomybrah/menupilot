import { NextRequest, NextResponse } from 'next/server'
import { google } from 'googleapis'
import Anthropic from '@anthropic-ai/sdk'
import { createClient } from '@supabase/supabase-js'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
)

interface FactureExtracted {
  fournisseur: string
  date_facture: string
  numero: string
  lignes: { designation: string; quantite: number; unite: string; prix_unitaire: number; montant_ht: number }[]
}

// POST: Import selected emails → download PDFs → Claude Vision → save to DB
export async function POST(req: NextRequest) {
  const { tokens, emailIds } = await req.json()

  if (!tokens?.access_token || !Array.isArray(emailIds) || emailIds.length === 0) {
    return NextResponse.json({ error: 'Paramètres manquants' }, { status: 400 })
  }

  const apiKey = process.env.ANTHROPIC_API_KEY
  if (!apiKey) {
    return NextResponse.json({ error: 'Clé Anthropic manquante' }, { status: 500 })
  }

  const oauth2Client = new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    process.env.GOOGLE_REDIRECT_URI
  )
  oauth2Client.setCredentials(tokens)

  const gmail = google.gmail({ version: 'v1', auth: oauth2Client })
  const anthropic = new Anthropic({ apiKey })

  const results: { emailId: string; success: boolean; facture?: FactureExtracted; error?: string }[] = []

  for (const emailId of emailIds) {
    try {
      const { data: detail } = await gmail.users.messages.get({
        userId: 'me',
        id: emailId,
        format: 'full',
      })

      // Find first PDF attachment
      let attachmentId: string | null = null
      function findPdf(parts: unknown[]): void {
        for (const p of parts as { filename?: string; body?: { attachmentId?: string }; parts?: unknown[] }[]) {
          if (p.filename && p.filename.toLowerCase().endsWith('.pdf') && p.body?.attachmentId && !attachmentId) {
            attachmentId = p.body.attachmentId
          }
          if (p.parts) findPdf(p.parts)
        }
      }
      if (detail.payload?.parts) findPdf(detail.payload.parts)

      if (!attachmentId) {
        results.push({ emailId, success: false, error: 'Pas de PDF' })
        continue
      }

      // Download attachment
      const { data: att } = await gmail.users.messages.attachments.get({
        userId: 'me',
        messageId: emailId,
        id: attachmentId,
      })

      if (!att.data) {
        results.push({ emailId, success: false, error: 'Téléchargement échoué' })
        continue
      }

      // Gmail uses URL-safe base64, convert to standard
      const base64 = att.data.replace(/-/g, '+').replace(/_/g, '/')

      // Send to Claude Vision
      const response = await anthropic.messages.create({
        model: 'claude-sonnet-4-20250514',
        max_tokens: 4096,
        messages: [{
          role: 'user',
          content: [
            { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: base64 } },
            { type: 'text', text: `Extrais les données de cette facture fournisseur. Retourne UNIQUEMENT un JSON sans markdown:
{
  "fournisseur": "nom",
  "date_facture": "YYYY-MM-DD",
  "numero": "N° facture",
  "lignes": [{"designation":"...","quantite":1,"unite":"kg","prix_unitaire":0,"montant_ht":0}]
}
Unités possibles: kg, L, pce, bt, lot. Si info manquante: chaîne vide ou 0.` }
          ]
        }]
      })

      const text = response.content[0].type === 'text' ? response.content[0].text : ''
      let jsonStr = text.trim()
      const m = text.match(/```(?:json)?\s*([\s\S]*?)```/)
      if (m) jsonStr = m[1].trim()

      const facture = JSON.parse(jsonStr) as FactureExtracted
      results.push({ emailId, success: true, facture })
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Erreur'
      results.push({ emailId, success: false, error: message })
    }
  }

  return NextResponse.json({ success: true, results })
}

// PUT: Save validated factures to DB
export async function PUT(req: NextRequest) {
  const { factures } = await req.json() as { factures: FactureExtracted[] }

  if (!Array.isArray(factures) || factures.length === 0) {
    return NextResponse.json({ error: 'Aucune facture' }, { status: 400 })
  }

  let saved = 0
  const errors: string[] = []

  for (const data of factures) {
    try {
      const { fournisseur, date_facture, numero, lignes } = data
      if (!fournisseur || !date_facture || !lignes?.length) {
        errors.push(`Données incomplètes: ${fournisseur}`)
        continue
      }

      // Find or create fournisseur
      let { data: fData } = await supabase.from('fournisseurs').select('id, nom').ilike('nom', `%${fournisseur}%`).limit(1).single()
      let fournisseurId = fData?.id
      let fournisseurNom = fData?.nom ?? fournisseur

      if (!fournisseurId) {
        const { data: newF } = await supabase.from('fournisseurs').insert({ nom: fournisseur }).select('id').single()
        fournisseurId = newF?.id
      }

      if (!fournisseurId) continue

      const montantHt = lignes.reduce((s, l) => s + l.montant_ht, 0)

      const { data: facture } = await supabase.from('factures').insert({
        fournisseur_id: fournisseurId,
        fournisseur_nom: fournisseurNom,
        date_facture,
        numero: numero || null,
        montant_ht: montantHt,
        montant_ttc: montantHt * 1.2,
        source: 'gmail',
        statut: 'importée',
      }).select().single()

      if (!facture) continue

      for (const ligne of lignes) {
        await supabase.from('lignes_facture').insert({
          facture_id: facture.id,
          designation: ligne.designation,
          quantite: ligne.quantite,
          unite: ligne.unite,
          prix_unitaire: ligne.prix_unitaire,
          montant_ht: ligne.montant_ht,
        })

        // Produit + historique prix + alertes
        let { data: produit } = await supabase.from('produits').select('id, dernier_prix').eq('nom', ligne.designation).eq('fournisseur_id', fournisseurId).single()

        if (!produit) {
          const { data: newP } = await supabase.from('produits').insert({
            nom: ligne.designation,
            categorie: 'Non catégorisé',
            fournisseur_id: fournisseurId,
            unite: ligne.unite,
            dernier_prix: ligne.prix_unitaire,
            date_dernier_prix: date_facture,
          }).select('id, dernier_prix').single()
          produit = newP
        }

        if (produit) {
          const ancienPrix = produit.dernier_prix
          await supabase.from('historique_prix').insert({
            produit_id: produit.id,
            fournisseur_id: fournisseurId,
            prix: ligne.prix_unitaire,
            date_prix: date_facture,
            facture_id: facture.id,
          })

          if (ancienPrix != null && ancienPrix !== ligne.prix_unitaire) {
            const variation = ((ligne.prix_unitaire - ancienPrix) / ancienPrix) * 100
            await supabase.from('alertes_prix').insert({
              produit_id: produit.id,
              fournisseur_id: fournisseurId,
              ancien_prix: ancienPrix,
              nouveau_prix: ligne.prix_unitaire,
              variation_pct: parseFloat(variation.toFixed(2)),
              date_detection: date_facture,
              vue: false,
            })
          }

          await supabase.from('produits').update({
            dernier_prix: ligne.prix_unitaire,
            prix_precedent: ancienPrix,
            date_dernier_prix: date_facture,
          }).eq('id', produit.id)
        }
      }
      saved++
    } catch (error) {
      const m = error instanceof Error ? error.message : 'erreur'
      errors.push(m)
    }
  }

  return NextResponse.json({ success: true, saved, errors })
}
