'use client'

import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { PageHeader } from '@/components/page-header'
import { AlertBadge } from '@/components/alert-badge'
import { PriceChart } from '@/components/price-chart'
import type { HistoriquePrix, AlertePrix } from '@/lib/types'

type PrixRow = HistoriquePrix & {
  produit?: { nom: string }
  fournisseur?: { nom: string }
}

type AlerteRow = AlertePrix & {
  produit?: { nom: string }
  fournisseur?: { nom: string }
}

export default function PrixPage() {
  const [historique, setHistorique] = useState<PrixRow[]>([])
  const [alertes, setAlertes] = useState<AlerteRow[]>([])
  const [tab, setTab] = useState<'alertes' | 'historique'>('alertes')
  const [loading, setLoading] = useState(true)
  const [selectedProduit, setSelectedProduit] = useState<string>('')
  const [chartData, setChartData] = useState<{ date: string; prix: number }[]>([])
  const [produits, setProduits] = useState<{ id: string; nom: string }[]>([])

  useEffect(() => {
    async function load() {
      const [hData, aData] = await Promise.all([
        supabase
          .from('historique_prix')
          .select('*, produit:produits(nom), fournisseur:fournisseurs(nom)')
          .order('date_prix', { ascending: false })
          .limit(50),
        supabase
          .from('alertes_prix')
          .select('*, produit:produits(nom), fournisseur:fournisseurs(nom)')
          .order('date_detection', { ascending: false })
          .limit(50),
      ])
      setHistorique(hData.data ?? [])
      setAlertes(aData.data ?? [])

      // Extract unique products from historique
      const prods = new Map<string, string>()
      for (const h of (hData.data ?? [])) {
        if (h.produit_id && h.produit?.nom) {
          prods.set(h.produit_id, h.produit.nom)
        }
      }
      setProduits(Array.from(prods, ([id, nom]) => ({ id, nom })))

      setLoading(false)
    }
    load()
  }, [])

  useEffect(() => {
    if (!selectedProduit) {
      setChartData([])
      return
    }
    async function loadChart() {
      const { data } = await supabase
        .from('historique_prix')
        .select('date_prix, prix')
        .eq('produit_id', selectedProduit)
        .order('date_prix', { ascending: true })
        .limit(30)
      setChartData((data ?? []).map(d => ({ date: d.date_prix, prix: d.prix })))
    }
    loadChart()
  }, [selectedProduit])

  async function markAsRead(id: string) {
    await supabase.from('alertes_prix').update({ vue: true }).eq('id', id)
    setAlertes(alertes.map(a => a.id === id ? { ...a, lue: true } : a))
  }

  return (
    <div>
      <PageHeader
        title="Prix & Alertes"
        description="Suivez l'évolution des prix de vos fournisseurs"
      />

      {/* Chart section */}
      {produits.length > 0 && (
        <div className="bg-card-bg border border-card-border rounded-xl p-6 mb-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold">Évolution des prix</h2>
            <select
              value={selectedProduit}
              onChange={e => setSelectedProduit(e.target.value)}
              className="border border-card-border rounded-lg px-3 py-1.5 text-sm"
            >
              <option value="">Sélectionner un produit...</option>
              {produits.map(p => (
                <option key={p.id} value={p.id}>{p.nom}</option>
              ))}
            </select>
          </div>
          {selectedProduit ? (
            <PriceChart data={chartData} height={220} />
          ) : (
            <div className="flex items-center justify-center h-32 text-muted text-sm">
              Sélectionnez un produit pour voir l'évolution de son prix
            </div>
          )}
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-1 mb-6 bg-gray-100 rounded-lg p-1 w-fit">
        <button
          onClick={() => setTab('alertes')}
          className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
            tab === 'alertes' ? 'bg-white shadow-sm' : 'text-muted hover:text-foreground'
          }`}
        >
          Alertes ({alertes.filter(a => !a.vue).length})
        </button>
        <button
          onClick={() => setTab('historique')}
          className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
            tab === 'historique' ? 'bg-white shadow-sm' : 'text-muted hover:text-foreground'
          }`}
        >
          Historique
        </button>
      </div>

      {loading ? (
        <div className="animate-pulse space-y-4">
          {[...Array(5)].map((_, i) => <div key={i} className="h-16 bg-card-border rounded-xl" />)}
        </div>
      ) : tab === 'alertes' ? (
        <div className="bg-card-bg border border-card-border rounded-xl">
          {alertes.length === 0 ? (
            <div className="p-12 text-center text-muted">
              <p className="text-lg font-medium">Aucune alerte</p>
              <p className="text-sm mt-1">Les alertes apparaîtront automatiquement quand un prix changera sur vos factures.</p>
            </div>
          ) : (
            <div className="divide-y divide-card-border">
              {alertes.map((a) => (
                <div key={a.id} className={`p-4 flex items-center justify-between ${a.vue ? 'opacity-60' : ''}`}>
                  <div className="flex items-center gap-4">
                    {!a.vue && <div className="w-2 h-2 rounded-full bg-accent" />}
                    <div>
                      <p className="font-medium">{a.produit?.nom ?? 'Produit'}</p>
                      <p className="text-sm text-muted">{a.fournisseur?.nom ?? 'Fournisseur'} — {new Date(a.date_detection ?? a.created_at).toLocaleDateString('fr-FR')}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-4">
                    <div className="text-right">
                      <AlertBadge
                        type={a.variation_pct > 0 ? 'hausse' : 'baisse'}
                        label={`${a.variation_pct > 0 ? '+' : ''}${a.variation_pct.toFixed(1)}%`}
                      />
                      <p className="text-sm text-muted mt-1">
                        {a.ancien_prix.toFixed(2)}€ → {a.nouveau_prix.toFixed(2)}€
                      </p>
                    </div>
                    {!a.vue && (
                      <button
                        onClick={() => markAsRead(a.id)}
                        className="text-xs text-muted hover:text-foreground"
                      >
                        Marquer lu
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="bg-card-bg border border-card-border rounded-xl overflow-hidden">
          {historique.length === 0 ? (
            <div className="p-12 text-center text-muted">
              <p className="text-lg font-medium">Aucun historique</p>
              <p className="text-sm mt-1">L&apos;historique se construit automatiquement à chaque facture importée.</p>
            </div>
          ) : (
            <table className="w-full">
              <thead>
                <tr className="border-b border-card-border bg-table-header-bg">
                  <th className="text-left px-6 py-3 text-sm font-medium text-muted">Date</th>
                  <th className="text-left px-6 py-3 text-sm font-medium text-muted">Produit</th>
                  <th className="text-left px-6 py-3 text-sm font-medium text-muted">Fournisseur</th>
                  <th className="text-right px-6 py-3 text-sm font-medium text-muted">Prix HT</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-card-border">
                {historique.map((h) => (
                  <tr key={h.id} className="hover:bg-table-header-bg">
                    <td className="px-6 py-4 text-sm text-muted">
                      {h.date_prix ? new Date(h.date_prix).toLocaleDateString('fr-FR') : '—'}
                    </td>
                    <td className="px-6 py-4 font-medium">{h.produit?.nom ?? '—'}</td>
                    <td className="px-6 py-4 text-sm">{h.fournisseur?.nom ?? '—'}</td>
                    <td className="px-6 py-4 text-right text-sm font-mono">{h.prix.toFixed(2)}€</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  )
}
