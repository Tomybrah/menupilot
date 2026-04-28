import { NextRequest, NextResponse } from 'next/server'
import * as XLSX from 'xlsx'
import Anthropic from '@anthropic-ai/sdk'
import { createClient } from '@supabase/supabase-js'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
)

interface InventaireProduct {
  fournisseur: string
  designation: string
  quantite: number
  prix_achat_ht: number
  categorie: string
}

export async function POST(req: NextRequest) {
  const formData = await req.formData()
  const file = formData.get('file') as File | null

  if (!file) {
    return NextResponse.json({ error: 'Aucun fichier fourni' }, { status: 400 })
  }

  const buffer = Buffer.from(await file.arrayBuffer())
  const wb = XLSX.read(buffer, { type: 'buffer' })

  const sheetsToRead = wb.SheetNames.filter(n =>
    n !== 'Export Summary' && !n.includes('CONSIGNES') && !n.includes('FDC')
  )

  const products: InventaireProduct[] = []

  for (const sheetName of sheetsToRead) {
    const ws = wb.Sheets[sheetName]
    if (!ws) continue
    const data = XLSX.utils.sheet_to_json(ws, { header: 1 }) as (string | number | null)[][]

    let currentFournisseur = ''
    const isLimonade = sheetName.includes('LIMONADE')
    const isSolide = sheetName.includes('SOLIDE')
    const categorie = isLimonade ? 'Boissons' : isSolide ? 'Alimentaire' : 'Matériel'

    for (const row of data) {
      if (!row || !row[1] || typeof row[1] !== 'string') continue
      if (row[1] === 'DESIGNATIONS ARTICLES') continue

      if (row[0] && typeof row[0] === 'string' && row[0].trim()) {
        currentFournisseur = row[0].trim()
      }

      const designation = (row[1] as string).trim()
      if (!designation) continue

      const quantite = typeof row[2] === 'number' ? row[2] : 0
      const prixAchat = typeof row[3] === 'number' ? row[3] : 0
      if (prixAchat === 0) continue

      products.push({ fournisseur: currentFournisseur, designation, quantite, prix_achat_ht: prixAchat, categorie })
    }
  }

  if (products.length === 0) {
    return NextResponse.json({ error: 'Aucun produit trouvé dans le fichier' }, { status: 400 })
  }

  // Step 1: Insert/update products in Supabase
  const { data: fournisseurs } = await supabase.from('fournisseurs').select('id, nom')
  const fournisseurMap = new Map<string, string>()
  for (const f of fournisseurs ?? []) {
    fournisseurMap.set(f.nom.toLowerCase(), f.id)
  }

  let created = 0
  let updated = 0

  for (const p of products) {
    // Try to find fournisseur
    const normF = p.fournisseur.toLowerCase()
    let fournisseurId: string | null = null
    for (const [key, id] of fournisseurMap) {
      if (key.includes(normF) || normF.includes(key)) {
        fournisseurId = id
        break
      }
    }

    // Determine sous-catégorie
    let sousCategorie = p.categorie
    const fl = p.fournisseur.toLowerCase()
    if (fl.includes('viande') || fl.includes('charcuterie')) sousCategorie = 'Viandes'
    else if (fl.includes('poisson')) sousCategorie = 'Poissons'
    else if (fl.includes('légume') || fl.includes('frais')) sousCategorie = 'Frais'
    else if (fl.includes('épicerie') || fl.includes('surgelé')) sousCategorie = 'Épicerie'
    else if (fl.includes('glace')) sousCategorie = 'Glaces'
    else if (fl.includes('cafétérie') || fl.includes('richard') || fl.includes('monin')) sousCategorie = 'Boissons'

    const { data: existing } = await supabase
      .from('produits')
      .select('id')
      .eq('nom', p.designation)
      .limit(1)
      .single()

    if (existing) {
      await supabase.from('produits').update({
        dernier_prix: p.prix_achat_ht,
        categorie: sousCategorie,
        sous_categorie: p.fournisseur,
        fournisseur_id: fournisseurId,
      }).eq('id', existing.id)
      updated++
    } else {
      const { error } = await supabase.from('produits').insert({
        nom: p.designation,
        categorie: sousCategorie,
        sous_categorie: p.fournisseur,
        unite: 'pce',
        fournisseur_id: fournisseurId,
        dernier_prix: p.prix_achat_ht,
      })
      if (!error) created++
    }
  }

  // Step 2: AI matching with Cashpad products (in batches)
  const { data: ventesData } = await supabase.from('ventes').select('produit_nom').not('produit_nom', 'is', null)
  const cashpadNames = [...new Set((ventesData ?? []).map(v => v.produit_nom as string))]

  let matches: { inventaire: string; cashpad: string; prix_achat: number }[] = []

  const apiKey = process.env.ANTHROPIC_API_KEY
  if (apiKey && cashpadNames.length > 0) {
    const anthropic = new Anthropic({ apiKey })
    const cashpadList = cashpadNames.join('\n')

    // Filter out matériel/entretien — no point matching those
    const matchableProducts = products.filter(p => {
      const f = p.fournisseur.toLowerCase()
      return !f.includes('verrerie') && !f.includes('couverts') && !f.includes('divers') && !f.includes('entretien')
    })

    // Process in batches of 40
    const batchSize = 40
    for (let i = 0; i < matchableProducts.length; i += batchSize) {
      const batch = matchableProducts.slice(i, i + batchSize)
      const invList = batch.map(p => `${p.designation} (${p.prix_achat_ht}€, ${p.fournisseur})`).join('\n')

      try {
        const response = await anthropic.messages.create({
          model: 'claude-sonnet-4-20250514',
          max_tokens: 4096,
          messages: [{
            role: 'user',
            content: `Tu es un expert en restauration. Fais correspondre ces produits INVENTAIRE aux produits CASHPAD du même restaurant.

INVENTAIRE (matières premières achetées) :
${invList}

CASHPAD (produits vendus en caisse) :
${cashpadList}

Règles :
- "COCA" inventaire → "COCA COLA" cashpad
- "KOBUS 30L" (fût) → "KOBUS 25cl" et "KOBUS 50cl" (verres)
- "MAGRET" → "MAGRET CANARD"
- "SAUMON FRAIS" → tous les plats au saumon
- Un fût de bière correspond aux différents formats servis
- Un vin en bouteille correspond aux différents formats (14cl, 25cl, 50cl, BT)
- Ignore les produits inventaire sans correspondance cashpad évidente

Retourne UNIQUEMENT un JSON array valide, PAS de markdown :
[{"inventaire":"NOM","cashpad":["NOM1","NOM2"],"prix_achat":12.50}]`
          }]
        })

        const text = response.content[0].type === 'text' ? response.content[0].text : ''
        let jsonStr = text.trim()
        const jsonMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/)
        if (jsonMatch) jsonStr = jsonMatch[1].trim()

        const aiMatches = JSON.parse(jsonStr) as { inventaire: string; cashpad: string[]; prix_achat: number }[]

        for (const m of aiMatches) {
          const invProduct = batch.find(p => p.designation === m.inventaire)
          if (!invProduct) continue

          for (const cashpadName of m.cashpad) {
            matches.push({ inventaire: m.inventaire, cashpad: cashpadName, prix_achat: m.prix_achat })

            // Create produit for this cashpad name if it doesn't exist
            const { data: existingProduit } = await supabase
              .from('produits')
              .select('id')
              .eq('nom', cashpadName)
              .limit(1)
              .single()

            if (!existingProduit) {
              await supabase.from('produits').insert({
                nom: cashpadName,
                categorie: invProduct.categorie,
                sous_categorie: invProduct.fournisseur,
                unite: 'pce',
                dernier_prix: invProduct.prix_achat_ht,
              })
            } else {
              // Update existing with inventaire price
              await supabase.from('produits').update({
                dernier_prix: invProduct.prix_achat_ht,
              }).eq('id', existingProduit.id)
            }
          }
        }
      } catch {
        // This batch failed, continue with next
      }
    }
  }

  return NextResponse.json({
    success: true,
    stats: {
      total_produits: products.length,
      crees: created,
      mis_a_jour: updated,
      matches_cashpad: matches.length,
      fournisseurs: [...new Set(products.map(p => p.fournisseur))],
      ai_matching: !!apiKey,
    },
    matches: matches.slice(0, 50),
  })
}
