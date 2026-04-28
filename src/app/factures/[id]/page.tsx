'use client'

import { useEffect, useState } from 'react'
import { use } from 'react'
import Link from 'next/link'
import { supabase } from '@/lib/supabase'
import { PageHeader } from '@/components/page-header'
import type { Facture, LigneFacture } from '@/lib/types'

export default function FactureDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const [facture, setFacture] = useState<Facture & { fournisseur?: { nom: string } } | null>(null)
  const [lignes, setLignes] = useState<LigneFacture[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function load() {
      const [fData, lData] = await Promise.all([
        supabase.from('factures').select('*, fournisseur:fournisseurs(nom)').eq('id', id).single(),
        supabase.from('lignes_facture').select('*').eq('facture_id', id).order('created_at'),
      ])
      setFacture(fData.data as typeof facture)
      setLignes(lData.data ?? [])
      setLoading(false)
    }
    load()
  }, [id])

  if (loading) return <div className="animate-pulse"><div className="h-8 bg-card-border rounded w-48" /></div>
  if (!facture) return <div className="text-center py-12 text-muted">Facture introuvable</div>

  return (
    <div>
      <div className="mb-4">
        <Link href="/factures" className="text-sm text-accent hover:underline">&larr; Retour aux factures</Link>
      </div>

      <PageHeader
        title={`Facture ${facture.numero ?? ''}`}
        description={`${facture.fournisseur?.nom ?? 'Fournisseur inconnu'} — ${new Date(facture.date_facture).toLocaleDateString('fr-FR')}`}
      />

      {/* Résumé */}
      <div className="grid grid-cols-3 gap-6 mb-8">
        <div className="bg-card-bg border border-card-border rounded-xl p-4">
          <p className="text-sm text-muted">Montant HT</p>
          <p className="text-xl font-bold mt-1">{facture.montant_ht?.toFixed(2) ?? '—'}€</p>
        </div>
        <div className="bg-card-bg border border-card-border rounded-xl p-4">
          <p className="text-sm text-muted">TVA</p>
          <p className="text-xl font-bold mt-1">{facture.montant_ht && facture.montant_ttc ? (facture.montant_ttc - facture.montant_ht).toFixed(2) : '—'}€</p>
        </div>
        <div className="bg-card-bg border border-card-border rounded-xl p-4">
          <p className="text-sm text-muted">Montant TTC</p>
          <p className="text-xl font-bold mt-1">{facture.montant_ttc?.toFixed(2) ?? '—'}€</p>
        </div>
      </div>

      {/* Lignes */}
      <div className="bg-card-bg border border-card-border rounded-xl overflow-hidden">
        <div className="p-6 border-b border-card-border">
          <h2 className="text-lg font-semibold">Lignes de facture ({lignes.length})</h2>
        </div>
        {lignes.length === 0 ? (
          <div className="p-8 text-center text-muted">Aucune ligne de facture</div>
        ) : (
          <table className="w-full">
            <thead>
              <tr className="border-b border-card-border bg-table-header-bg">
                <th className="text-left px-6 py-3 text-sm font-medium text-muted">Désignation</th>
                <th className="text-right px-6 py-3 text-sm font-medium text-muted">Quantité</th>
                <th className="text-left px-6 py-3 text-sm font-medium text-muted">Unité</th>
                <th className="text-right px-6 py-3 text-sm font-medium text-muted">PU HT</th>
                <th className="text-right px-6 py-3 text-sm font-medium text-muted">Montant HT</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-card-border">
              {lignes.map((l) => (
                <tr key={l.id} className="hover:bg-table-header-bg">
                  <td className="px-6 py-4 font-medium">{l.designation}</td>
                  <td className="px-6 py-4 text-right text-sm">{l.quantite}</td>
                  <td className="px-6 py-4 text-sm text-muted">{l.unite ?? '—'}</td>
                  <td className="px-6 py-4 text-right text-sm">{l.prix_unitaire.toFixed(2)}€</td>
                  <td className="px-6 py-4 text-right text-sm font-medium">{l.montant_ht.toFixed(2)}€</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-card-border bg-table-header-bg">
                <td colSpan={4} className="px-6 py-3 text-right text-sm font-medium">Total HT</td>
                <td className="px-6 py-3 text-right font-bold">
                  {lignes.reduce((sum, l) => sum + l.montant_ht, 0).toFixed(2)}€
                </td>
              </tr>
            </tfoot>
          </table>
        )}
      </div>
    </div>
  )
}
