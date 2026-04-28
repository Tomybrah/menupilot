'use client'

import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { STAFF_SERVEURS, STAFF_CUISINE } from '@/lib/staff-data'
import { PageHeader } from '@/components/page-header'
import { KpiCard } from '@/components/kpi-card'
import { LoadingSpinner } from '@/components/loading-spinner'

interface MonthPnl {
  mois: string
  ca_ttc: number
  achats_ht: number
  staff_serveurs: number
  staff_cuisine: number
  staff_direction: number
  staff_total: number
  resultat: number
  food_cost_pct: number
  staff_cost_pct: number
}

export default function PnlPage() {
  const [data, setData] = useState<MonthPnl[]>([])
  const [loading, setLoading] = useState(true)
  const [directionBrut, setDirectionBrut] = useState(4000)
  const [chargesPct, setChargesPct] = useState(45)
  const [showConfig, setShowConfig] = useState(false)

  useEffect(() => {
    const saved = localStorage.getItem('pnl_config')
    if (saved) {
      const cfg = JSON.parse(saved)
      if (cfg.directionBrut) setDirectionBrut(cfg.directionBrut)
      if (cfg.chargesPct) setChargesPct(cfg.chargesPct)
    }
  }, [])

  useEffect(() => {
    async function load() {
      // Get ventes (CA) — exclude staff categories
      let allVentes: { mois: string; ca_ttc: number }[] = []
      let from = 0
      while (true) {
        const { data: batch } = await supabase
          .from('ventes')
          .select('mois, ca_ttc')
          .not('categorie', 'like', 'STAFF%')
          .range(from, from + 999)
        if (!batch || batch.length === 0) break
        allVentes = allVentes.concat(batch)
        from += batch.length
        if (batch.length < 1000) break
      }

      const { data: factures } = await supabase.from('factures').select('date_facture, montant_ht')

      // Aggregate CA by month
      const caMap = new Map<string, number>()
      for (const v of allVentes) {
        if (!v.mois) continue
        const mois = typeof v.mois === 'string' && v.mois.length === 10 ? v.mois.substring(0, 7) : v.mois
        caMap.set(mois, (caMap.get(mois) ?? 0) + (v.ca_ttc ?? 0))
      }

      // Aggregate achats by month
      const achatsMap = new Map<string, number>()
      for (const f of factures ?? []) {
        if (!f.date_facture) continue
        const mois = f.date_facture.substring(0, 7)
        achatsMap.set(mois, (achatsMap.get(mois) ?? 0) + (f.montant_ht ?? 0))
      }

      const chargesMultiplier = 1 + chargesPct / 100
      const directionCharge = directionBrut * chargesMultiplier

      const allMonths = [...new Set([...caMap.keys()])]
      allMonths.sort()

      const rows: MonthPnl[] = []
      for (const mois of allMonths) {
        const ca = caMap.get(mois) ?? 0
        const achats = achatsMap.get(mois) ?? 0
        const staffServeurs = STAFF_SERVEURS[mois] ?? 0
        const staffCuisine = STAFF_CUISINE[mois] ?? 0
        const staffDirection = directionCharge
        const staffTotal = staffServeurs + staffCuisine + staffDirection
        const resultat = ca - achats - staffTotal
        const foodCost = ca > 0 ? (achats / ca) * 100 : 0
        const staffCostPct = ca > 0 ? (staffTotal / ca) * 100 : 0

        rows.push({ mois, ca_ttc: ca, achats_ht: achats, staff_serveurs: staffServeurs, staff_cuisine: staffCuisine, staff_direction: staffDirection, staff_total: staffTotal, resultat, food_cost_pct: foodCost, staff_cost_pct: staffCostPct })
      }

      setData(rows)
      setLoading(false)
    }
    load()
  }, [directionBrut, chargesPct])

  function saveConfig() {
    localStorage.setItem('pnl_config', JSON.stringify({ directionBrut, chargesPct }))
    setShowConfig(false)
  }

  const totalCA = data.reduce((s, d) => s + d.ca_ttc, 0)
  const totalAchats = data.reduce((s, d) => s + d.achats_ht, 0)
  const totalStaff = data.reduce((s, d) => s + d.staff_total, 0)
  const totalResultat = data.reduce((s, d) => s + d.resultat, 0)
  const avgFoodCost = totalCA > 0 ? (totalAchats / totalCA) * 100 : 0
  const avgStaffCost = totalCA > 0 ? (totalStaff / totalCA) * 100 : 0

  const fmt = (n: number) => n.toLocaleString('fr-FR', { maximumFractionDigits: 0 })

  if (loading) return <LoadingSpinner message="Chargement du P&L..." />

  return (
    <div>
      <PageHeader
        title="P&L — Compte de résultat"
        description="CA vs Achats vs Staff — vue mensuelle avec données réelles"
        action={
          <button onClick={() => setShowConfig(!showConfig)} className="px-4 py-2 border border-card-border rounded-lg text-sm font-medium hover:bg-hover-bg">
            Configurer
          </button>
        }
      />

      {showConfig && (
        <div className="bg-card-bg border border-card-border rounded-xl p-6 mb-6">
          <h3 className="font-semibold mb-4">Configuration</h3>
          <p className="text-xs text-muted mb-4">Les coûts serveurs et cuisine sont importés depuis vos fichiers réels. Seul le salaire direction est configurable ici.</p>
          <div className="grid grid-cols-2 gap-4 mb-4">
            <div>
              <label className="block text-sm text-muted mb-1">Direction (brut mensuel)</label>
              <div className="flex items-center gap-2">
                <input type="number" value={directionBrut} onChange={e => setDirectionBrut(parseFloat(e.target.value) || 0)} className="w-28 border border-card-border rounded-lg px-3 py-2 text-sm bg-card-bg" min="0" step="100" />
                <span className="text-sm text-muted">€</span>
              </div>
            </div>
            <div>
              <label className="block text-sm text-muted mb-1">Charges patronales</label>
              <div className="flex items-center gap-2">
                <input type="number" value={chargesPct} onChange={e => setChargesPct(parseFloat(e.target.value) || 0)} className="w-20 border border-card-border rounded-lg px-3 py-2 text-sm bg-card-bg" min="0" max="100" />
                <span className="text-sm text-muted">%</span>
              </div>
            </div>
          </div>
          <button onClick={saveConfig} className="px-4 py-2 bg-accent text-white rounded-lg text-sm font-medium hover:bg-accent/90">Enregistrer</button>
        </div>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 mb-6">
        <KpiCard title="CA TTC" value={`${fmt(totalCA)}€`} subtitle={`${data.length} mois`} color="blue" />
        <KpiCard title="Achats" value={`${fmt(totalAchats)}€`} subtitle={`${avgFoodCost.toFixed(1)}% du CA`} color="yellow" />
        <KpiCard title="Staff total" value={`${fmt(totalStaff)}€`} subtitle={`${avgStaffCost.toFixed(0)}% du CA`} color="blue" />
        <KpiCard title="Résultat" value={`${totalResultat >= 0 ? '+' : ''}${fmt(totalResultat)}€`} color={totalResultat >= 0 ? 'green' : 'red'} />
        <KpiCard title="Marge nette" value={`${totalCA > 0 ? ((totalResultat / totalCA) * 100).toFixed(1) : 0}%`} color={totalResultat >= 0 ? 'green' : 'red'} />
      </div>

      {/* Table */}
      <div className="bg-card-bg border border-card-border rounded-xl overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr className="border-b border-card-border bg-table-header-bg">
              <th className="text-left px-4 py-3 text-xs font-medium text-muted uppercase">Mois</th>
              <th className="text-right px-4 py-3 text-xs font-medium text-muted uppercase">CA TTC</th>
              <th className="text-right px-4 py-3 text-xs font-medium text-muted uppercase">Achats</th>
              <th className="text-right px-4 py-3 text-xs font-medium text-muted uppercase">Food %</th>
              <th className="text-right px-4 py-3 text-xs font-medium text-muted uppercase">Serveurs</th>
              <th className="text-right px-4 py-3 text-xs font-medium text-muted uppercase">Cuisine</th>
              <th className="text-right px-4 py-3 text-xs font-medium text-muted uppercase">Direction</th>
              <th className="text-right px-4 py-3 text-xs font-medium text-muted uppercase">Staff %</th>
              <th className="text-right px-4 py-3 text-xs font-medium text-muted uppercase font-bold">Résultat</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-card-border">
            {data.map(d => (
              <tr key={d.mois} className="hover:bg-hover-bg">
                <td className="px-4 py-3 text-sm font-medium capitalize">
                  {new Date(d.mois + '-01').toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}
                </td>
                <td className="px-4 py-3 text-sm text-right font-mono">{fmt(d.ca_ttc)}€</td>
                <td className="px-4 py-3 text-sm text-right font-mono">{fmt(d.achats_ht)}€</td>
                <td className="px-4 py-3 text-sm text-right">
                  <span className={d.food_cost_pct <= 30 ? 'text-success' : d.food_cost_pct <= 35 ? '' : 'text-danger font-medium'}>
                    {d.food_cost_pct.toFixed(1)}%
                  </span>
                </td>
                <td className="px-4 py-3 text-sm text-right font-mono">{fmt(d.staff_serveurs)}€</td>
                <td className="px-4 py-3 text-sm text-right font-mono">{fmt(d.staff_cuisine)}€</td>
                <td className="px-4 py-3 text-sm text-right font-mono">{fmt(d.staff_direction)}€</td>
                <td className="px-4 py-3 text-sm text-right">
                  <span className={d.staff_cost_pct <= 35 ? 'text-success' : d.staff_cost_pct <= 45 ? '' : 'text-danger font-medium'}>
                    {d.staff_cost_pct.toFixed(0)}%
                  </span>
                </td>
                <td className="px-4 py-3 text-right font-bold text-sm">
                  <span className={d.resultat >= 0 ? 'text-success' : 'text-danger'}>
                    {d.resultat >= 0 ? '+' : ''}{fmt(d.resultat)}€
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-card-border bg-table-header-bg font-bold">
              <td className="px-4 py-3 text-sm">Total</td>
              <td className="px-4 py-3 text-sm text-right font-mono">{fmt(totalCA)}€</td>
              <td className="px-4 py-3 text-sm text-right font-mono">{fmt(totalAchats)}€</td>
              <td className="px-4 py-3 text-sm text-right">{avgFoodCost.toFixed(1)}%</td>
              <td className="px-4 py-3 text-sm text-right font-mono">{fmt(data.reduce((s, d) => s + d.staff_serveurs, 0))}€</td>
              <td className="px-4 py-3 text-sm text-right font-mono">{fmt(data.reduce((s, d) => s + d.staff_cuisine, 0))}€</td>
              <td className="px-4 py-3 text-sm text-right font-mono">{fmt(data.reduce((s, d) => s + d.staff_direction, 0))}€</td>
              <td className="px-4 py-3 text-sm text-right">{avgStaffCost.toFixed(0)}%</td>
              <td className="px-4 py-3 text-right text-sm">
                <span className={totalResultat >= 0 ? 'text-success' : 'text-danger'}>
                  {totalResultat >= 0 ? '+' : ''}{fmt(totalResultat)}€
                </span>
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  )
}
