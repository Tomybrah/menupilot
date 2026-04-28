'use client'

import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { PageHeader } from '@/components/page-header'
import { AlertBadge } from '@/components/alert-badge'

interface SurconsoRow {
  produit: string
  categorie: string
  achats_qte: number
  ventes_qte: number
  ecart_qte: number
  cout_unitaire: number
  perte_euros: number
}

export default function SurconsommationPage() {
  const [data, setData] = useState<SurconsoRow[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function load() {
      const [facturesRes, ventesRes, produitsRes] = await Promise.all([
        supabase.from('lignes_facture').select('designation, quantite, prix_unitaire'),
        supabase.from('ventes').select('produit_nom, quantite'),
        supabase.from('produits').select('nom, categorie, dernier_prix'),
      ])

      const lignes = facturesRes.data ?? []
      const ventes = ventesRes.data ?? []
      const produits = produitsRes.data ?? []

      // Aggregate achats par produit
      const achatsMap = new Map<string, { qte: number; cout: number }>()
      for (const l of lignes) {
        const key = l.designation.toLowerCase().trim()
        const current = achatsMap.get(key) ?? { qte: 0, cout: 0 }
        current.qte += l.quantite
        current.cout = l.prix_unitaire // Last known price
        achatsMap.set(key, current)
      }

      // Aggregate ventes par produit
      const ventesMap = new Map<string, number>()
      for (const v of ventes) {
        if (!v.produit_nom) continue
        const key = v.produit_nom.toLowerCase().trim()
        ventesMap.set(key, (ventesMap.get(key) ?? 0) + (v.quantite ?? 0))
      }

      // Build produit info map
      const produitMap = new Map<string, { categorie: string; cout: number }>()
      for (const p of produits) {
        produitMap.set(p.nom.toLowerCase().trim(), {
          categorie: p.categorie ?? 'Non catégorisé',
          cout: p.dernier_prix ?? 0,
        })
      }

      // Merge data
      const rows: SurconsoRow[] = []
      const allKeys = new Set([...achatsMap.keys(), ...ventesMap.keys()])

      for (const key of allKeys) {
        const achat = achatsMap.get(key)
        const venteQte = ventesMap.get(key) ?? 0
        const achatQte = achat?.qte ?? 0
        const info = produitMap.get(key)
        const cout = achat?.cout ?? info?.cout ?? 0

        if (achatQte === 0 && venteQte === 0) continue

        const ecart = achatQte - venteQte
        rows.push({
          produit: key.charAt(0).toUpperCase() + key.slice(1),
          categorie: info?.categorie ?? 'Non catégorisé',
          achats_qte: achatQte,
          ventes_qte: venteQte,
          ecart_qte: ecart,
          cout_unitaire: cout,
          perte_euros: ecart > 0 ? ecart * cout : 0,
        })
      }

      // Sort by perte descending
      rows.sort((a, b) => b.perte_euros - a.perte_euros)
      setData(rows)
      setLoading(false)
    }
    load()
  }, [])

  const totalPerte = data.reduce((sum, r) => sum + r.perte_euros, 0)
  const itemsAvecPerte = data.filter(r => r.perte_euros > 0)

  return (
    <div>
      <PageHeader
        title="Surconsommation"
        description="Achats - Ventes = surconsommation (sans inventaire physique)"
      />

      {/* Summary */}
      <div className="grid grid-cols-3 gap-6 mb-6">
        <div className="bg-danger-light border border-danger/20 rounded-xl p-4">
          <p className="text-sm text-danger/70">Perte totale estimée</p>
          <p className="text-2xl font-bold mt-1 text-danger">
            {totalPerte.toLocaleString('fr-FR', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}€
          </p>
        </div>
        <div className="bg-card-bg border border-card-border rounded-xl p-4">
          <p className="text-sm text-muted">Produits avec surconso</p>
          <p className="text-2xl font-bold mt-1">{itemsAvecPerte.length}</p>
        </div>
        <div className="bg-card-bg border border-card-border rounded-xl p-4">
          <p className="text-sm text-muted">Produits analysés</p>
          <p className="text-2xl font-bold mt-1">{data.length}</p>
        </div>
      </div>

      <div className="bg-card-bg border border-card-border rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-muted">Chargement...</div>
        ) : data.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-lg font-medium text-muted">Pas encore de données</p>
            <p className="text-sm text-muted mt-1">
              Importez des factures et des ventes pour détecter la surconsommation.
            </p>
          </div>
        ) : (
          <table className="w-full">
            <thead>
              <tr className="border-b border-card-border bg-table-header-bg">
                <th className="text-left px-6 py-3 text-sm font-medium text-muted">Produit</th>
                <th className="text-left px-6 py-3 text-sm font-medium text-muted">Catégorie</th>
                <th className="text-right px-6 py-3 text-sm font-medium text-muted">Acheté</th>
                <th className="text-right px-6 py-3 text-sm font-medium text-muted">Vendu</th>
                <th className="text-right px-6 py-3 text-sm font-medium text-muted">Écart</th>
                <th className="text-right px-6 py-3 text-sm font-medium text-muted">Coût unit.</th>
                <th className="text-right px-6 py-3 text-sm font-medium text-muted">Perte €</th>
                <th className="px-6 py-3"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-card-border">
              {data.map((r, i) => (
                <tr key={i} className="hover:bg-table-header-bg">
                  <td className="px-6 py-3 font-medium text-sm">{r.produit}</td>
                  <td className="px-6 py-3 text-sm text-muted">{r.categorie}</td>
                  <td className="px-6 py-3 text-sm text-right">{r.achats_qte.toLocaleString('fr-FR')}</td>
                  <td className="px-6 py-3 text-sm text-right">{r.ventes_qte.toLocaleString('fr-FR')}</td>
                  <td className="px-6 py-3 text-sm text-right">
                    <span className={r.ecart_qte > 0 ? 'text-danger font-medium' : 'text-success'}>
                      {r.ecart_qte > 0 ? '+' : ''}{r.ecart_qte.toLocaleString('fr-FR')}
                    </span>
                  </td>
                  <td className="px-6 py-3 text-sm text-right">{r.cout_unitaire.toFixed(2)}€</td>
                  <td className="px-6 py-3 text-right font-bold text-sm">
                    {r.perte_euros > 0 ? (
                      <span className="text-danger">{r.perte_euros.toLocaleString('fr-FR', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}€</span>
                    ) : (
                      <span className="text-success">0€</span>
                    )}
                  </td>
                  <td className="px-6 py-3">
                    {r.perte_euros > 100 && (
                      <AlertBadge type="hausse" label="Attention" />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {itemsAvecPerte.length > 0 && (
        <div className="mt-6 bg-warning-light border border-warning/20 rounded-xl p-4">
          <h3 className="font-semibold text-warning">Causes possibles de surconsommation</h3>
          <ul className="mt-2 text-sm text-warning/80 space-y-1">
            <li>• Portions trop généreuses</li>
            <li>• Produits périmés / jetés</li>
            <li>• Casse en cuisine</li>
            <li>• Offerts non comptabilisés</li>
            <li>• Vol ou démarque inconnue</li>
          </ul>
        </div>
      )}
    </div>
  )
}
