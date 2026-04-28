'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { supabase } from '@/lib/supabase'
import { PageHeader } from '@/components/page-header'
import type { Fournisseur } from '@/lib/types'

export default function FournisseursPage() {
  const [fournisseurs, setFournisseurs] = useState<Fournisseur[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function load() {
      const { data } = await supabase
        .from('fournisseurs')
        .select('*')
        .order('nom')
      setFournisseurs(data ?? [])
      setLoading(false)
    }
    load()
  }, [])

  if (loading) {
    return (
      <div className="animate-pulse space-y-4">
        <div className="h-8 bg-card-border rounded w-48" />
        {[...Array(5)].map((_, i) => (
          <div key={i} className="h-16 bg-card-border rounded-xl" />
        ))}
      </div>
    )
  }

  return (
    <div>
      <PageHeader
        title="Fournisseurs"
        description={`${fournisseurs.length} fournisseur${fournisseurs.length > 1 ? 's' : ''} enregistré${fournisseurs.length > 1 ? 's' : ''}`}
        action={
          <button className="px-4 py-2 bg-accent text-white rounded-lg text-sm font-medium hover:bg-accent/90 transition-colors">
            + Ajouter un fournisseur
          </button>
        }
      />

      <div className="bg-card-bg border border-card-border rounded-xl overflow-hidden">
        <table className="w-full">
          <thead>
            <tr className="border-b border-card-border bg-table-header-bg">
              <th className="text-left px-6 py-3 text-sm font-medium text-muted">Nom</th>
              <th className="text-left px-6 py-3 text-sm font-medium text-muted">Mode commande</th>
              <th className="text-left px-6 py-3 text-sm font-medium text-muted">Contact</th>
              <th className="text-left px-6 py-3 text-sm font-medium text-muted">Téléphone</th>
              <th className="text-left px-6 py-3 text-sm font-medium text-muted">Email</th>
              <th className="px-6 py-3"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-card-border">
            {fournisseurs.map((f) => (
              <tr key={f.id} className="hover:bg-table-header-bg transition-colors">
                <td className="px-6 py-4">
                  <Link href={`/fournisseurs/${f.id}`} className="font-medium text-accent hover:underline">
                    {f.nom}
                  </Link>
                </td>
                <td className="px-6 py-4 text-sm text-muted">{f.mode_commande ?? '—'}</td>
                <td className="px-6 py-4 text-sm">{f.contact ?? '—'}</td>
                <td className="px-6 py-4 text-sm text-muted">{f.telephone ?? '—'}</td>
                <td className="px-6 py-4 text-sm text-muted">{f.email ?? '—'}</td>
                <td className="px-6 py-4 text-right">
                  <Link href={`/fournisseurs/${f.id}`} className="text-sm text-accent hover:underline">
                    Voir
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
