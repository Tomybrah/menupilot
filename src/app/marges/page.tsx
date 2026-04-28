'use client'

import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { PageHeader } from '@/components/page-header'
import { KpiCard } from '@/components/kpi-card'
import { LoadingSpinner } from '@/components/loading-spinner'

interface MargeRow {
  nom: string
  categorie_cashpad: string
  section: string
  prix_vente_ttc: number
  cout_achat_ht: number
  marge_euro: number
  marge_pct: number
  volume: number
  profit_total: number
  produit_id?: string
}

const SECTIONS: { key: string; label: string; categories: string[] }[] = [
  { key: 'all', label: 'Tout', categories: [] },
  { key: 'cuisine', label: 'Cuisine', categories: ['PLATS', 'ENTREES', 'SALADES', 'SANDWICHES', 'SNACKS', 'MENU'] },
  { key: 'desserts', label: 'Desserts', categories: ['DESSERTS', 'GLACES'] },
  { key: 'boissons', label: 'Boissons', categories: ['BOISSONS CHAUDES', 'BOISSONS FRAÎCHES', 'EAUX'] },
  { key: 'bieres', label: 'Bières', categories: ['BIERES'] },
  { key: 'vins', label: 'Vins', categories: ['VINS'] },
  { key: 'cocktails', label: 'Cocktails & Alcools', categories: ['COCKTAILS', 'ALCOOLS', 'APERITIFS', 'DIGESTIFS', 'WHISKIES'] },
]

function getSection(categorie: string): string {
  for (const s of SECTIONS) {
    if (s.categories.includes(categorie)) return s.key
  }
  return 'autre'
}

export default function MargesPage() {
  const [marges, setMarges] = useState<MargeRow[]>([])
  const [loading, setLoading] = useState(true)
  const [sortField, setSortField] = useState<keyof MargeRow>('profit_total')
  const [sortAsc, setSortAsc] = useState(false)
  const [activeSection, setActiveSection] = useState('all')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editValue, setEditValue] = useState('')

  useEffect(() => {
    async function load() {
      const [produitsRes] = await Promise.all([
        supabase.from('produits').select('*'),
      ])

      // Paginate ventes (Supabase limits to 1000)
      let allVentes: { produit_nom: string; ca_ttc: number; quantite: number; categorie: string; prix_moyen: number }[] = []
      let from = 0
      while (true) {
        const { data: batch } = await supabase
          .from('ventes')
          .select('produit_nom, ca_ttc, quantite, categorie, prix_moyen')
          .not('categorie', 'like', 'STAFF%')
          .range(from, from + 999)
        if (!batch || batch.length === 0) break
        allVentes = allVentes.concat(batch)
        from += batch.length
        if (batch.length < 1000) break
      }

      const produits = produitsRes.data ?? []
      const ventes = allVentes

      // Aggregate ventes by product name — keep cashpad category
      const ventesMap = new Map<string, { totalQte: number; totalCA: number; prixMoyen: number; categorie: string }>()
      for (const v of ventes) {
        if (!v.produit_nom) continue
        const key = v.produit_nom.toLowerCase().trim()
        const current = ventesMap.get(key) ?? { totalQte: 0, totalCA: 0, prixMoyen: 0, categorie: v.categorie ?? '' }
        current.totalQte += v.quantite ?? 0
        current.totalCA += v.ca_ttc ?? 0
        current.prixMoyen = current.totalQte > 0 ? current.totalCA / current.totalQte : (v.prix_moyen ?? 0)
        if (!current.categorie && v.categorie) current.categorie = v.categorie
        ventesMap.set(key, current)
      }

      // Build produit lookup by name
      const produitMap = new Map<string, { id: string; dernier_prix: number | null }>()
      for (const p of produits) {
        produitMap.set(p.nom.toLowerCase().trim(), { id: p.id, dernier_prix: p.dernier_prix })
      }

      // Build rows from ventes (not produits) — this way we show all sold products
      const rows: MargeRow[] = []
      const seen = new Set<string>()

      for (const [key, venteData] of ventesMap) {
        if (seen.has(key)) continue
        seen.add(key)

        const volume = venteData.totalQte
        const prixVente = venteData.prixMoyen
        if (volume === 0 || prixVente === 0) continue

        // Find cost from produits
        const produit = produitMap.get(key)
        const coutAchat = produit?.dernier_prix ?? 0

        const margeEuro = prixVente - coutAchat
        const margePct = prixVente > 0 ? (margeEuro / prixVente) * 100 : 0
        const categorieCashpad = venteData.categorie

        rows.push({
          nom: key.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' '),
          categorie_cashpad: categorieCashpad,
          section: getSection(categorieCashpad),
          prix_vente_ttc: prixVente,
          cout_achat_ht: coutAchat,
          marge_euro: margeEuro,
          marge_pct: margePct,
          volume,
          profit_total: margeEuro * volume,
          produit_id: produit?.id,
        })
      }

      setMarges(rows)
      setLoading(false)
    }
    load()
  }, [])

  const filteredMarges = marges
    .filter(m => activeSection === 'all' || m.section === activeSection)
    .sort((a, b) => {
      const aVal = a[sortField]
      const bVal = b[sortField]
      if (typeof aVal === 'number' && typeof bVal === 'number') {
        return sortAsc ? aVal - bVal : bVal - aVal
      }
      return sortAsc ? String(aVal).localeCompare(String(bVal)) : String(bVal).localeCompare(String(aVal))
    })

  function handleSort(field: keyof MargeRow) {
    if (sortField === field) setSortAsc(!sortAsc)
    else { setSortField(field); setSortAsc(false) }
  }

  async function saveCost(row: MargeRow) {
    const newCost = parseFloat(editValue.replace(',', '.'))
    if (isNaN(newCost) || newCost < 0) { setEditingId(null); return }

    if (row.produit_id) {
      await supabase.from('produits').update({ dernier_prix: newCost }).eq('id', row.produit_id)
    } else {
      await supabase.from('produits').insert({
        nom: row.nom.toUpperCase(),
        categorie: row.categorie_cashpad,
        unite: 'pce',
        dernier_prix: newCost,
      })
    }

    setMarges(marges.map(m => {
      if (m.nom !== row.nom) return m
      const margeEuro = m.prix_vente_ttc - newCost
      return {
        ...m,
        cout_achat_ht: newCost,
        marge_euro: margeEuro,
        marge_pct: m.prix_vente_ttc > 0 ? (margeEuro / m.prix_vente_ttc) * 100 : 0,
        profit_total: margeEuro * m.volume,
      }
    }))
    setEditingId(null)
  }

  const totalProfit = filteredMarges.reduce((sum, m) => sum + m.profit_total, 0)
  const totalCA = filteredMarges.reduce((sum, m) => sum + m.prix_vente_ttc * m.volume, 0)
  const avgMarge = filteredMarges.length > 0
    ? filteredMarges.reduce((s, m) => s + m.marge_pct, 0) / filteredMarges.length : 0
  const withCost = filteredMarges.filter(m => m.cout_achat_ht > 0).length

  if (loading) return <LoadingSpinner message="Chargement des marges..." />

  return (
    <div>
      <PageHeader
        title="Marges & Profits"
        description="Classement par profit en euros — ce qui compte vraiment"
      />

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <KpiCard title="Profit total" value={`${totalProfit.toLocaleString('fr-FR', { maximumFractionDigits: 0 })}€`} color="green" />
        <KpiCard title="CA total" value={`${totalCA.toLocaleString('fr-FR', { maximumFractionDigits: 0 })}€`} color="blue" />
        <KpiCard title="Marge moyenne" value={`${avgMarge.toFixed(0)}%`} color={avgMarge >= 70 ? 'green' : avgMarge >= 50 ? 'yellow' : 'red'} />
        <KpiCard title="Avec coût d'achat" value={`${withCost}/${filteredMarges.length}`} subtitle="produits" color="blue" />
      </div>

      {/* Section tabs */}
      <div className="flex gap-1 mb-6 bg-card-bg border border-card-border rounded-lg p-1 overflow-x-auto">
        {SECTIONS.map(s => (
          <button
            key={s.key}
            onClick={() => setActiveSection(s.key)}
            className={`px-3 py-2 rounded-md text-sm font-medium whitespace-nowrap transition-colors ${
              activeSection === s.key ? 'bg-accent text-white' : 'text-muted hover:text-foreground'
            }`}
          >
            {s.label}
            <span className="ml-1.5 text-xs opacity-70">
              {s.key === 'all' ? marges.length : marges.filter(m => m.section === s.key).length}
            </span>
          </button>
        ))}
      </div>

      {/* Table */}
      <div className="bg-card-bg border border-card-border rounded-xl overflow-hidden">
        {filteredMarges.length === 0 ? (
          <div className="p-12 text-center text-muted">
            <p className="text-lg font-medium">Aucun produit dans cette section</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-card-border bg-table-header-bg">
                  <SortHeader label="Produit" field="nom" current={sortField} asc={sortAsc} onClick={handleSort} />
                  <th className="text-left px-4 py-3 text-xs font-medium text-muted uppercase">Cat.</th>
                  <SortHeader label="Prix vente" field="prix_vente_ttc" current={sortField} asc={sortAsc} onClick={handleSort} align="right" />
                  <SortHeader label="Coût" field="cout_achat_ht" current={sortField} asc={sortAsc} onClick={handleSort} align="right" />
                  <SortHeader label="Marge/u" field="marge_euro" current={sortField} asc={sortAsc} onClick={handleSort} align="right" />
                  <SortHeader label="%" field="marge_pct" current={sortField} asc={sortAsc} onClick={handleSort} align="right" />
                  <SortHeader label="Vol." field="volume" current={sortField} asc={sortAsc} onClick={handleSort} align="right" />
                  <SortHeader label="PROFIT" field="profit_total" current={sortField} asc={sortAsc} onClick={handleSort} align="right" />
                </tr>
              </thead>
              <tbody className="divide-y divide-card-border">
                {filteredMarges.map((m) => (
                  <tr key={m.nom} className="hover:bg-hover-bg">
                    <td className="px-4 py-3 font-medium text-sm">{m.nom}</td>
                    <td className="px-4 py-3 text-xs text-muted">{m.categorie_cashpad}</td>
                    <td className="px-4 py-3 text-sm text-right font-mono">{m.prix_vente_ttc.toFixed(2)}€</td>
                    <td className="px-4 py-3 text-sm text-right">
                      {editingId === m.nom ? (
                        <input
                          type="text"
                          value={editValue}
                          onChange={e => setEditValue(e.target.value)}
                          onBlur={() => saveCost(m)}
                          onKeyDown={e => { if (e.key === 'Enter') saveCost(m); if (e.key === 'Escape') setEditingId(null) }}
                          className="w-20 px-2 py-1 border border-accent rounded text-right text-sm bg-card-bg"
                          autoFocus
                        />
                      ) : (
                        <button
                          onClick={() => { setEditingId(m.nom); setEditValue(m.cout_achat_ht.toFixed(2)) }}
                          className={`font-mono hover:underline ${m.cout_achat_ht === 0 ? 'text-muted italic' : ''}`}
                          title="Cliquer pour modifier"
                        >
                          {m.cout_achat_ht > 0 ? `${m.cout_achat_ht.toFixed(2)}€` : '-- €'}
                        </button>
                      )}
                    </td>
                    <td className="px-4 py-3 text-sm text-right font-mono">{m.cout_achat_ht > 0 ? `${m.marge_euro.toFixed(2)}€` : '--'}</td>
                    <td className="px-4 py-3 text-sm text-right">
                      {m.cout_achat_ht > 0 ? (
                        <span className={m.marge_pct >= 70 ? 'text-success font-medium' : m.marge_pct >= 50 ? '' : 'text-danger font-medium'}>
                          {m.marge_pct.toFixed(0)}%
                        </span>
                      ) : '--'}
                    </td>
                    <td className="px-4 py-3 text-sm text-right">{m.volume.toLocaleString('fr-FR')}</td>
                    <td className="px-4 py-3 text-right font-bold text-sm">
                      {m.cout_achat_ht > 0 ? (
                        <span className={m.profit_total > 0 ? 'text-success' : 'text-danger'}>
                          {m.profit_total.toLocaleString('fr-FR', { maximumFractionDigits: 0 })}€
                        </span>
                      ) : (
                        <span className="text-muted">--</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}

function SortHeader({
  label, field, current, asc, onClick, align = 'left'
}: {
  label: string; field: keyof MargeRow; current: keyof MargeRow; asc: boolean
  onClick: (field: keyof MargeRow) => void; align?: 'left' | 'right'
}) {
  const isActive = current === field
  return (
    <th
      className={`px-4 py-3 text-xs font-medium text-muted uppercase cursor-pointer hover:text-foreground select-none ${
        align === 'right' ? 'text-right' : 'text-left'
      } ${isActive ? 'text-foreground' : ''}`}
      onClick={() => onClick(field)}
    >
      {label} {isActive ? (asc ? '↑' : '↓') : ''}
    </th>
  )
}
