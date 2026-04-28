'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { supabase } from '@/lib/supabase'
import { STAFF_SERVEURS, STAFF_CUISINE } from '@/lib/staff-data'
import { KpiCard } from '@/components/kpi-card'
import { PageHeader } from '@/components/page-header'
import { AlertBadge } from '@/components/alert-badge'
import { LoadingSpinner } from '@/components/loading-spinner'
import type { AlertePrix } from '@/lib/types'

export default function DashboardPage() {
  const [stats, setStats] = useState({
    ca_total: 0,
    food_cost_pct: 0,
    staff_cost_pct: 0,
    resultat: 0,
    fournisseurs: 0,
    produits_vendus: 0,
    factures: 0,
    alertes: 0,
  })
  const [alertes, setAlertes] = useState<(AlertePrix & { produit?: { nom: string }; fournisseur?: { nom: string } })[]>([])
  const [topProfits, setTopProfits] = useState<{ nom: string; profit: number; volume: number }[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function loadData() {
      const [fournisseurs, factures, alertesData] = await Promise.all([
        supabase.from('fournisseurs').select('*', { count: 'exact', head: true }),
        supabase.from('factures').select('*', { count: 'exact', head: true }),
        supabase.from('alertes_prix').select('*, produit:produits(nom), fournisseur:fournisseurs(nom)').order('date_detection', { ascending: false }).limit(5),
      ])

      // Paginate ventes
      let allVentes: { produit_nom: string; ca_ttc: number; quantite: number; categorie: string; prix_moyen: number }[] = []
      let from = 0
      while (true) {
        const { data: batch } = await supabase.from('ventes').select('produit_nom, ca_ttc, quantite, categorie, prix_moyen').not('categorie', 'like', 'STAFF%').range(from, from + 999)
        if (!batch || batch.length === 0) break
        allVentes = allVentes.concat(batch)
        from += batch.length
        if (batch.length < 1000) break
      }

      // Aggregate
      const totalCA = allVentes.reduce((s, v) => s + (v.ca_ttc ?? 0), 0)
      const uniqueProducts = new Set(allVentes.map(v => v.produit_nom)).size

      // Get achats total
      const { data: facturesData } = await supabase.from('factures').select('montant_ht')
      const totalAchats = (facturesData ?? []).reduce((s, f) => s + (f.montant_ht ?? 0), 0)

      // Staff totals
      const totalStaffServeurs = Object.values(STAFF_SERVEURS).reduce((s, v) => s + v, 0)
      const totalStaffCuisine = Object.values(STAFF_CUISINE).reduce((s, v) => s + v, 0)
      const totalStaff = totalStaffServeurs + totalStaffCuisine

      const foodCostPct = totalCA > 0 ? (totalAchats / totalCA) * 100 : 0
      const staffCostPct = totalCA > 0 ? (totalStaff / totalCA) * 100 : 0
      const resultat = totalCA - totalAchats - totalStaff

      // Top profits — aggregate by product
      const produits = await supabase.from('produits').select('nom, dernier_prix')
      const prixMap = new Map<string, number>()
      for (const p of produits.data ?? []) {
        prixMap.set(p.nom.toLowerCase().trim(), p.dernier_prix ?? 0)
      }

      const ventesAgg = new Map<string, { ca: number; qte: number; prixMoyen: number }>()
      for (const v of allVentes) {
        if (!v.produit_nom) continue
        const key = v.produit_nom.toLowerCase().trim()
        const cur = ventesAgg.get(key) ?? { ca: 0, qte: 0, prixMoyen: 0 }
        cur.ca += v.ca_ttc ?? 0
        cur.qte += v.quantite ?? 0
        cur.prixMoyen = cur.qte > 0 ? cur.ca / cur.qte : (v.prix_moyen ?? 0)
        ventesAgg.set(key, cur)
      }

      const profits: { nom: string; profit: number; volume: number }[] = []
      for (const [key, data] of ventesAgg) {
        const cout = prixMap.get(key) ?? 0
        if (cout === 0 || data.qte === 0) continue
        const margeUnit = data.prixMoyen - cout
        profits.push({
          nom: key.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' '),
          profit: margeUnit * data.qte,
          volume: data.qte,
        })
      }
      profits.sort((a, b) => b.profit - a.profit)

      setStats({
        ca_total: totalCA,
        food_cost_pct: foodCostPct,
        staff_cost_pct: staffCostPct,
        resultat,
        fournisseurs: fournisseurs.count ?? 0,
        produits_vendus: uniqueProducts,
        factures: factures.count ?? 0,
        alertes: alertesData.data?.filter((a: AlertePrix) => !a.vue).length ?? 0,
      })
      setAlertes((alertesData.data as typeof alertes) ?? [])
      setTopProfits(profits.slice(0, 8))
      setLoading(false)
    }
    loadData()
  }, [])

  if (loading) return <LoadingSpinner message="Chargement..." />

  const fmt = (n: number) => n.toLocaleString('fr-FR', { maximumFractionDigits: 0 })

  // Score de santé : 0-100 basé sur food cost, staff cost, résultat
  const foodScore = stats.food_cost_pct <= 25 ? 30 : stats.food_cost_pct <= 30 ? 25 : stats.food_cost_pct <= 35 ? 15 : 5
  const staffScore = stats.staff_cost_pct <= 30 ? 30 : stats.staff_cost_pct <= 40 ? 20 : stats.staff_cost_pct <= 50 ? 10 : 5
  const resultScore = stats.resultat > 0 ? Math.min(40, Math.round((stats.resultat / stats.ca_total) * 200)) : 0
  const healthScore = Math.min(100, foodScore + staffScore + resultScore)
  const scoreColor = healthScore >= 70 ? '#22c55e' : healthScore >= 50 ? '#f59e0b' : '#ef4444'

  return (
    <div>
      <PageHeader title="Tableau de bord" description={`Oct 2025 — Mars 2026 • ${stats.produits_vendus} produits vendus`} />

      {/* Score + KPIs principaux */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4 mb-8">
        <div className="bg-card-bg border border-card-border rounded-xl p-6 flex items-center gap-4">
          <div className="relative w-16 h-16 flex-shrink-0">
            <svg className="w-16 h-16 -rotate-90" viewBox="0 0 100 100">
              <circle cx="50" cy="50" r="40" fill="none" stroke="var(--card-border)" strokeWidth="8" />
              <circle cx="50" cy="50" r="40" fill="none" stroke={scoreColor} strokeWidth="8"
                strokeDasharray={`${healthScore * 2.51} ${100 * 2.51}`} strokeLinecap="round" />
            </svg>
            <div className="absolute inset-0 flex items-center justify-center">
              <span className="text-lg font-bold">{healthScore}</span>
            </div>
          </div>
          <div>
            <p className="text-sm font-medium">Santé</p>
            <p className="text-xs text-muted">{healthScore >= 70 ? 'Bonne forme' : healthScore >= 50 ? 'À surveiller' : 'Attention'}</p>
          </div>
        </div>
        <KpiCard title="CA TTC" value={`${fmt(stats.ca_total)}€`} subtitle="6 mois" color="blue" />
        <KpiCard title="Food cost" value={`${stats.food_cost_pct.toFixed(1)}%`} color={stats.food_cost_pct <= 30 ? 'green' : stats.food_cost_pct <= 35 ? 'yellow' : 'red'} />
        <KpiCard title="Staff" value={`${stats.staff_cost_pct.toFixed(0)}%`} subtitle="du CA" color="blue" />
        <KpiCard title="Résultat" value={`${stats.resultat >= 0 ? '+' : ''}${fmt(stats.resultat)}€`} color={stats.resultat >= 0 ? 'green' : 'red'} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
        {/* Top profits */}
        <div className="bg-card-bg border border-card-border rounded-xl">
          <div className="p-4 border-b border-card-border flex items-center justify-between">
            <h2 className="font-semibold">Top produits par profit</h2>
            <Link href="/marges" className="text-xs text-accent hover:underline">Voir tout</Link>
          </div>
          {topProfits.length === 0 ? (
            <div className="p-8 text-center text-muted text-sm">Importez l'inventaire pour voir les profits</div>
          ) : (
            <div className="divide-y divide-card-border">
              {topProfits.map((p, i) => (
                <div key={i} className="px-4 py-3 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <span className="text-xs text-muted w-5">{i + 1}.</span>
                    <span className="text-sm font-medium">{p.nom}</span>
                  </div>
                  <div className="text-right">
                    <span className="text-sm font-bold text-success">{fmt(p.profit)}€</span>
                    <span className="text-xs text-muted ml-2">({fmt(p.volume)} vendus)</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Dernières alertes prix */}
        <div className="bg-card-bg border border-card-border rounded-xl">
          <div className="p-4 border-b border-card-border flex items-center justify-between">
            <h2 className="font-semibold">Alertes prix{stats.alertes > 0 ? ` (${stats.alertes})` : ''}</h2>
            <Link href="/prix" className="text-xs text-accent hover:underline">Voir tout</Link>
          </div>
          {alertes.length === 0 ? (
            <div className="p-8 text-center text-muted text-sm">Aucune alerte pour le moment</div>
          ) : (
            <div className="divide-y divide-card-border">
              {alertes.map((alerte) => (
                <div key={alerte.id} className="px-4 py-3 flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium">{alerte.produit?.nom ?? 'Produit'}</p>
                    <p className="text-xs text-muted">{alerte.fournisseur?.nom ?? 'Fournisseur'}</p>
                  </div>
                  <div className="text-right">
                    <AlertBadge
                      type={alerte.variation_pct > 0 ? 'hausse' : 'baisse'}
                      label={`${alerte.variation_pct > 0 ? '+' : ''}${alerte.variation_pct.toFixed(1)}%`}
                    />
                    <p className="text-xs text-muted mt-1">{alerte.ancien_prix.toFixed(2)}€ → {alerte.nouveau_prix.toFixed(2)}€</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Quick stats */}
      <div className="grid grid-cols-3 gap-4">
        <KpiCard title="Fournisseurs" value={stats.fournisseurs.toString()} subtitle="actifs" color="blue" />
        <KpiCard title="Factures" value={stats.factures.toString()} subtitle="importées" color="yellow" />
        <KpiCard title="Alertes" value={stats.alertes.toString()} subtitle="non lues" color={stats.alertes > 0 ? 'red' : 'green'} />
      </div>
    </div>
  )
}
