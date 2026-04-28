import { NextRequest, NextResponse } from 'next/server'
import * as XLSX from 'xlsx'
import { createClient } from '@supabase/supabase-js'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
)

export async function POST(req: NextRequest) {
  const formData = await req.formData()
  const file = formData.get('file') as File | null

  if (!file) {
    return NextResponse.json({ error: 'Aucun fichier fourni' }, { status: 400 })
  }

  const buffer = Buffer.from(await file.arrayBuffer())
  const wb = XLSX.read(buffer, { type: 'buffer' })
  const ws = wb.Sheets[wb.SheetNames[0]]
  const data = XLSX.utils.sheet_to_json(ws, { header: 1 }) as (string | number | null)[][]

  // Find the date row (contains Excel serial numbers for months)
  let dateRowIndex = -1
  let months: string[] = []
  for (let i = 0; i < Math.min(20, data.length); i++) {
    const row = data[i]
    if (row && row[0] === 'Catégorie' && row[1] === 'Produit') {
      dateRowIndex = i
      // Extract months from serial numbers
      for (let col = 2; col < row.length; col += 2) {
        const val = row[col]
        if (typeof val === 'number' && val > 40000) {
          const d = XLSX.SSF.parse_date_code(val)
          months.push(`${d.y}-${String(d.m).padStart(2, '0')}`)
        }
      }
      break
    }
  }

  if (dateRowIndex === -1 || months.length === 0) {
    return NextResponse.json({ error: 'Format de fichier non reconnu. Vérifiez que c\'est un export Cashpad.' }, { status: 400 })
  }

  // Parse data rows (start after header + sub-header)
  const dataStartRow = dateRowIndex + 2
  const ventes: { produit_nom: string; categorie: string; mois: string; quantite: number; ca_ttc: number; prix_moyen: number }[] = []
  let currentCategorie = ''

  for (let i = dataStartRow; i < data.length; i++) {
    const row = data[i]
    if (!row || !row[1]) continue
    if (row[0] === 'Total') break

    // Update category
    if (row[0] && typeof row[0] === 'string') {
      currentCategorie = row[0].replace(/\//g, '').trim()
    }

    const produitNom = String(row[1]).trim()
    if (!produitNom) continue

    // Extract monthly data (pairs of Quantité, Montant)
    for (let m = 0; m < months.length; m++) {
      const qteCol = 2 + m * 2
      const montantCol = 3 + m * 2
      const quantite = typeof row[qteCol] === 'number' ? row[qteCol] as number : 0
      const montant = typeof row[montantCol] === 'number' ? row[montantCol] as number : 0

      if (quantite === 0 && montant === 0) continue

      ventes.push({
        produit_nom: produitNom,
        categorie: currentCategorie,
        mois: `${months[m]}-01`,
        quantite,
        ca_ttc: montant,
        prix_moyen: quantite > 0 ? Math.round((montant / quantite) * 100) / 100 : 0,
      })
    }
  }

  if (ventes.length === 0) {
    return NextResponse.json({ error: 'Aucune donnée de vente trouvée dans le fichier' }, { status: 400 })
  }

  // Clear existing ventes before reimport
  await supabase.from('ventes').delete().neq('id', '00000000-0000-0000-0000-000000000000')

  // Insert in batches of 200
  let inserted = 0
  let errors = 0
  for (let i = 0; i < ventes.length; i += 200) {
    const batch = ventes.slice(i, i + 200)
    const { error } = await supabase.from('ventes').insert(batch)
    if (error) {
      // Try one by one as fallback
      for (const v of batch) {
        const { error: singleErr } = await supabase.from('ventes').insert(v)
        if (singleErr) errors++
        else inserted++
      }
    } else {
      inserted += batch.length
    }
  }

  // Count unique products and months
  const uniqueProducts = new Set(ventes.map(v => v.produit_nom))
  const uniqueMonths = new Set(ventes.map(v => v.mois))
  const totalCA = ventes.reduce((sum, v) => sum + v.ca_ttc, 0)

  return NextResponse.json({
    success: true,
    stats: {
      lignes_importees: inserted,
      erreurs: errors,
      produits: uniqueProducts.size,
      mois: Array.from(uniqueMonths).sort(),
      ca_total_ttc: Math.round(totalCA * 100) / 100,
    },
    preview: ventes.slice(0, 10),
  })
}
