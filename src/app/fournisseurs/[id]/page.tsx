'use client'

import { useEffect, useState } from 'react'
import { use } from 'react'
import Link from 'next/link'
import { supabase } from '@/lib/supabase'
import { PageHeader } from '@/components/page-header'
import { AlertBadge } from '@/components/alert-badge'
import type { Fournisseur, Produit, HistoriquePrix } from '@/lib/types'

export default function FournisseurDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const [fournisseur, setFournisseur] = useState<Fournisseur | null>(null)
  const [produits, setProduits] = useState<Produit[]>([])
  const [historique, setHistorique] = useState<HistoriquePrix[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function load() {
      const [fData, pData, hData] = await Promise.all([
        supabase.from('fournisseurs').select('*').eq('id', id).single(),
        supabase.from('produits').select('*').eq('fournisseur_id', id).order('nom'),
        supabase.from('historique_prix').select('*, produit:produits(nom)').eq('fournisseur_id', id).order('date_prix', { ascending: false }).limit(20),
      ])
      setFournisseur(fData.data)
      setProduits(pData.data ?? [])
      setHistorique(hData.data ?? [])
      setLoading(false)
    }
    load()
  }, [id])

  if (loading) {
    return <div className="animate-pulse"><div className="h-8 bg-card-border rounded w-48" /></div>
  }

  if (!fournisseur) {
    return <div className="text-center py-12 text-muted">Fournisseur introuvable</div>
  }

  return (
    <div>
      <div className="mb-4">
        <Link href="/fournisseurs" className="text-sm text-accent hover:underline">&larr; Retour aux fournisseurs</Link>
      </div>

      <PageHeader
        title={fournisseur.nom}
        description={fournisseur.mode_commande ?? undefined}
      />

      {/* Infos fournisseur */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
        <InfoCard label="Contact" value={fournisseur.contact} />
        <InfoCard label="Téléphone" value={fournisseur.telephone} />
        <InfoCard label="Email" value={fournisseur.email} />
      </div>

      {/* Produits */}
      <div className="bg-card-bg border border-card-border rounded-xl mb-8">
        <div className="p-6 border-b border-card-border">
          <h2 className="text-lg font-semibold">Produits ({produits.length})</h2>
        </div>
        {produits.length === 0 ? (
          <div className="p-8 text-center text-muted">Aucun produit associé à ce fournisseur</div>
        ) : (
          <table className="w-full">
            <thead>
              <tr className="border-b border-card-border bg-table-header-bg">
                <th className="text-left px-6 py-3 text-sm font-medium text-muted">Produit</th>
                <th className="text-left px-6 py-3 text-sm font-medium text-muted">Catégorie</th>
                <th className="text-left px-6 py-3 text-sm font-medium text-muted">Unité</th>
                <th className="text-right px-6 py-3 text-sm font-medium text-muted">Prix achat HT</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-card-border">
              {produits.map((p) => (
                <tr key={p.id} className="hover:bg-table-header-bg">
                  <td className="px-6 py-4 font-medium">{p.nom}</td>
                  <td className="px-6 py-4 text-sm text-muted">{p.categorie ?? '—'}</td>
                  <td className="px-6 py-4 text-sm text-muted">{p.unite ?? '—'}</td>
                  <td className="px-6 py-4 text-right text-sm">
                    {p.dernier_prix != null ? `${p.dernier_prix.toFixed(2)}€` : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Historique prix */}
      <div className="bg-card-bg border border-card-border rounded-xl">
        <div className="p-6 border-b border-card-border">
          <h2 className="text-lg font-semibold">Historique des prix</h2>
        </div>
        {historique.length === 0 ? (
          <div className="p-8 text-center text-muted">Aucun historique de prix</div>
        ) : (
          <table className="w-full">
            <thead>
              <tr className="border-b border-card-border bg-table-header-bg">
                <th className="text-left px-6 py-3 text-sm font-medium text-muted">Date</th>
                <th className="text-left px-6 py-3 text-sm font-medium text-muted">Produit</th>
                <th className="text-right px-6 py-3 text-sm font-medium text-muted">Prix HT</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-card-border">
              {historique.map((h) => (
                <tr key={h.id} className="hover:bg-table-header-bg">
                  <td className="px-6 py-4 text-sm text-muted">
                    {h.date_prix ? new Date(h.date_prix).toLocaleDateString('fr-FR') : '—'}
                  </td>
                  <td className="px-6 py-4 font-medium">{(h as HistoriquePrix & { produit?: { nom: string } }).produit?.nom ?? '—'}</td>
                  <td className="px-6 py-4 text-right text-sm">{h.prix.toFixed(2)}€</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}

function InfoCard({ label, value }: { label: string; value?: string | null }) {
  return (
    <div className="bg-card-bg border border-card-border rounded-xl p-4">
      <p className="text-sm text-muted">{label}</p>
      <p className="font-medium mt-1">{value ?? '—'}</p>
    </div>
  )
}
