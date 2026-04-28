import { NextRequest, NextResponse } from 'next/server'
import Anthropic from '@anthropic-ai/sdk'
import { createClient } from '@supabase/supabase-js'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
)

// POST: Upload file → Claude Vision → extract data
export async function POST(req: NextRequest) {
  const apiKey = process.env.ANTHROPIC_API_KEY
  if (!apiKey) {
    return NextResponse.json({ error: 'Clé API Anthropic non configurée. Ajoutez ANTHROPIC_API_KEY dans .env.local' }, { status: 500 })
  }

  const formData = await req.formData()
  const file = formData.get('file') as File | null

  if (!file) {
    return NextResponse.json({ error: 'Aucun fichier fourni' }, { status: 400 })
  }

  const buffer = Buffer.from(await file.arrayBuffer())
  const base64 = buffer.toString('base64')
  const mimeType = file.type || 'image/jpeg'

  // Determine media type for Claude
  let mediaType: 'image/jpeg' | 'image/png' | 'image/gif' | 'image/webp' | 'application/pdf'
  if (mimeType.includes('pdf')) {
    mediaType = 'application/pdf'
  } else if (mimeType.includes('png')) {
    mediaType = 'image/png'
  } else if (mimeType.includes('webp')) {
    mediaType = 'image/webp'
  } else {
    mediaType = 'image/jpeg'
  }

  const anthropic = new Anthropic({ apiKey })

  const content: Anthropic.ContentBlockParam[] = []

  if (mediaType === 'application/pdf') {
    content.push({
      type: 'document',
      source: { type: 'base64', media_type: 'application/pdf', data: base64 },
    })
  } else {
    content.push({
      type: 'image',
      source: { type: 'base64', media_type: mediaType, data: base64 },
    })
  }

  content.push({
    type: 'text',
    text: `Extrais les données de cette facture fournisseur de restaurant. Retourne UNIQUEMENT un JSON valide, sans markdown ni explication, avec cette structure exacte :

{
  "fournisseur": "Nom du fournisseur",
  "date_facture": "YYYY-MM-DD",
  "numero": "numéro de facture",
  "lignes": [
    {
      "designation": "nom du produit",
      "quantite": 5,
      "unite": "kg",
      "prix_unitaire": 12.50,
      "montant_ht": 62.50
    }
  ]
}

Règles :
- Les prix doivent être en HT (hors taxes)
- L'unité peut être : kg, L, pce (pièce), bt (bouteille), lot
- Si tu ne trouves pas une info, mets une chaîne vide ou 0
- Calcule montant_ht = quantite × prix_unitaire si non visible`
  })

  try {
    const response = await anthropic.messages.create({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 4096,
      messages: [{ role: 'user', content }],
    })

    const text = response.content[0].type === 'text' ? response.content[0].text : ''

    // Parse JSON from response (handle markdown code blocks)
    let jsonStr = text
    const jsonMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/)
    if (jsonMatch) {
      jsonStr = jsonMatch[1].trim()
    }

    const facture = JSON.parse(jsonStr)

    return NextResponse.json({ success: true, facture })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur inconnue'
    return NextResponse.json({ error: `Erreur lors de l'analyse : ${message}` }, { status: 500 })
  }
}

// PUT: Save validated scan result to database
export async function PUT(req: NextRequest) {
  const data = await req.json()
  const { fournisseur, date_facture, numero, lignes } = data

  if (!fournisseur || !date_facture || !lignes?.length) {
    return NextResponse.json({ error: 'Données incomplètes' }, { status: 400 })
  }

  // Find or match fournisseur
  let { data: fournisseurData } = await supabase
    .from('fournisseurs')
    .select('id, nom')
    .ilike('nom', `%${fournisseur}%`)
    .limit(1)
    .single()

  let fournisseurId = fournisseurData?.id
  let fournisseurNom = fournisseurData?.nom ?? fournisseur

  // If no match, create new fournisseur
  if (!fournisseurId) {
    const { data: newFournisseur } = await supabase
      .from('fournisseurs')
      .insert({ nom: fournisseur })
      .select('id')
      .single()
    fournisseurId = newFournisseur?.id
    fournisseurNom = fournisseur
  }

  if (!fournisseurId) {
    return NextResponse.json({ error: 'Impossible de créer le fournisseur' }, { status: 500 })
  }

  // Create facture
  const montantHt = lignes.reduce((sum: number, l: { montant_ht: number }) => sum + l.montant_ht, 0)

  const { data: facture, error: factureError } = await supabase
    .from('factures')
    .insert({
      fournisseur_id: fournisseurId,
      fournisseur_nom: fournisseurNom,
      date_facture,
      numero: numero || null,
      montant_ht: montantHt,
      montant_ttc: montantHt * 1.2,
      source: 'scan',
      statut: 'importée',
    })
    .select()
    .single()

  if (factureError || !facture) {
    return NextResponse.json({ error: 'Erreur création facture: ' + factureError?.message }, { status: 500 })
  }

  // Insert lignes + update produits + historique prix
  for (const ligne of lignes) {
    // Insert ligne facture
    await supabase.from('lignes_facture').insert({
      facture_id: facture.id,
      designation: ligne.designation,
      quantite: ligne.quantite,
      unite: ligne.unite,
      prix_unitaire: ligne.prix_unitaire,
      montant_ht: ligne.montant_ht,
    })

    // Find or create product
    let { data: produit } = await supabase
      .from('produits')
      .select('id, dernier_prix')
      .eq('nom', ligne.designation)
      .eq('fournisseur_id', fournisseurId)
      .single()

    if (!produit) {
      const { data: newProduit } = await supabase
        .from('produits')
        .insert({
          nom: ligne.designation,
          categorie: 'Non catégorisé',
          fournisseur_id: fournisseurId,
          unite: ligne.unite,
          dernier_prix: ligne.prix_unitaire,
          date_dernier_prix: date_facture,
        })
        .select('id, dernier_prix')
        .single()
      produit = newProduit
    }

    if (produit) {
      const ancienPrix = produit.dernier_prix

      // Add to price history
      await supabase.from('historique_prix').insert({
        produit_id: produit.id,
        fournisseur_id: fournisseurId,
        prix: ligne.prix_unitaire,
        date_prix: date_facture,
        facture_id: facture.id,
      })

      // Create price alert if changed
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

      // Update product price
      await supabase
        .from('produits')
        .update({
          dernier_prix: ligne.prix_unitaire,
          prix_precedent: ancienPrix,
          date_dernier_prix: date_facture,
        })
        .eq('id', produit.id)
    }
  }

  return NextResponse.json({ success: true, facture_id: facture.id })
}
