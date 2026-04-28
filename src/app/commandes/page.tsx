'use client'

import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { PageHeader } from '@/components/page-header'
import type { Commande, Fournisseur } from '@/lib/types'

type CommandeRow = Commande & { fournisseur?: { nom: string } }

export default function CommandesPage() {
  const [commandes, setCommandes] = useState<CommandeRow[]>([])
  const [fournisseurs, setFournisseurs] = useState<Fournisseur[]>([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)

  useEffect(() => {
    loadData()
  }, [])

  async function loadData() {
    const [cData, fData] = await Promise.all([
      supabase.from('commandes').select('*, fournisseur:fournisseurs(nom)').order('date_commande', { ascending: false }),
      supabase.from('fournisseurs').select('*').order('nom'),
    ])
    setCommandes(cData.data ?? [])
    setFournisseurs(fData.data ?? [])
    setLoading(false)
  }

  return (
    <div>
      <PageHeader
        title="Commandes"
        description="Gérez et suivez vos commandes fournisseurs"
        action={
          <button
            onClick={() => setShowForm(!showForm)}
            className="px-4 py-2 bg-accent text-white rounded-lg text-sm font-medium hover:bg-accent/90 transition-colors"
          >
            + Nouvelle commande
          </button>
        }
      />

      {showForm && (
        <CommandeForm
          fournisseurs={fournisseurs}
          onClose={() => { setShowForm(false); loadData() }}
        />
      )}

      <div className="bg-card-bg border border-card-border rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-muted">Chargement...</div>
        ) : commandes.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-lg font-medium text-muted">Aucune commande</p>
            <p className="text-sm text-muted mt-1">Créez votre première commande fournisseur</p>
          </div>
        ) : (
          <table className="w-full">
            <thead>
              <tr className="border-b border-card-border bg-table-header-bg">
                <th className="text-left px-6 py-3 text-sm font-medium text-muted">Date</th>
                <th className="text-left px-6 py-3 text-sm font-medium text-muted">Fournisseur</th>
                <th className="text-left px-6 py-3 text-sm font-medium text-muted">Mode d'envoi</th>
                <th className="text-left px-6 py-3 text-sm font-medium text-muted">Statut</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-card-border">
              {commandes.map((c) => (
                <tr key={c.id} className="hover:bg-table-header-bg">
                  <td className="px-6 py-4 text-sm">{new Date(c.date_commande).toLocaleDateString('fr-FR')}</td>
                  <td className="px-6 py-4 text-sm font-medium">{c.fournisseur?.nom ?? '—'}</td>
                  <td className="px-6 py-4 text-sm">{c.mode_envoi ?? '—'}</td>
                  <td className="px-6 py-4">
                    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                      c.statut === 'envoyée' ? 'bg-accent-light text-accent' :
                      c.statut === 'livrée' ? 'bg-success-light text-success' :
                      'bg-gray-100 text-gray-600'
                    }`}>
                      {c.statut ?? 'brouillon'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}

function CommandeForm({ fournisseurs, onClose }: { fournisseurs: Fournisseur[]; onClose: () => void }) {
  const [fournisseurId, setFournisseurId] = useState('')
  const [dateCommande, setDateCommande] = useState(new Date().toISOString().split('T')[0])
  const [modeEnvoi, setModeEnvoi] = useState('sms')
  const [saving, setSaving] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!fournisseurId) return
    setSaving(true)

    const { error } = await supabase
      .from('commandes')
      .insert({
        fournisseur_id: fournisseurId,
        date_commande: dateCommande,
        mode_envoi: modeEnvoi,
        statut: 'brouillon',
      })
      .select()
      .single()

    if (error) {
      alert('Erreur lors de la création: ' + error.message)
      setSaving(false)
      return
    }

    setSaving(false)
    onClose()
  }

  return (
    <div className="bg-card-bg border border-card-border rounded-xl p-6 mb-8">
      <h2 className="text-lg font-semibold mb-4">Nouvelle commande</h2>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-3 gap-4">
          <div>
            <label className="block text-sm font-medium text-muted mb-1">Fournisseur</label>
            <select
              value={fournisseurId}
              onChange={(e) => setFournisseurId(e.target.value)}
              className="w-full border border-card-border rounded-lg px-3 py-2 text-sm"
              required
            >
              <option value="">Sélectionner...</option>
              {fournisseurs.map(f => (
                <option key={f.id} value={f.id}>{f.nom}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-muted mb-1">Date</label>
            <input
              type="date"
              value={dateCommande}
              onChange={(e) => setDateCommande(e.target.value)}
              className="w-full border border-card-border rounded-lg px-3 py-2 text-sm"
              required
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-muted mb-1">Mode d'envoi</label>
            <select
              value={modeEnvoi}
              onChange={(e) => setModeEnvoi(e.target.value)}
              className="w-full border border-card-border rounded-lg px-3 py-2 text-sm"
            >
              <option value="sms">SMS</option>
              <option value="email">Email</option>
              <option value="telephone">Téléphone</option>
            </select>
          </div>
        </div>

        <div className="flex justify-end gap-3 pt-2 border-t border-card-border">
          <button type="button" onClick={onClose} className="px-4 py-2 text-sm text-muted hover:text-foreground">
            Annuler
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 bg-accent text-white rounded-lg text-sm font-medium hover:bg-accent/90 disabled:opacity-50"
          >
            {saving ? 'Enregistrement...' : 'Créer la commande'}
          </button>
        </div>
      </form>
    </div>
  )
}
