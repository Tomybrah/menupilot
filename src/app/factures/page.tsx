'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { supabase } from '@/lib/supabase'
import { PageHeader } from '@/components/page-header'
import type { Facture } from '@/lib/types'

export default function FacturesPage() {
  const [factures, setFactures] = useState<Facture[]>([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)

  useEffect(() => {
    loadFactures()
  }, [])

  async function loadFactures() {
    const { data } = await supabase
      .from('factures')
      .select('*, fournisseur:fournisseurs(nom)')
      .order('date_facture', { ascending: false })
    setFactures(data ?? [])
    setLoading(false)
  }

  return (
    <div>
      <PageHeader
        title="Factures"
        description="Importez et suivez vos factures fournisseurs"
        action={
          <button
            onClick={() => setShowForm(!showForm)}
            className="px-4 py-2 bg-accent text-white rounded-lg text-sm font-medium hover:bg-accent/90 transition-colors"
          >
            + Nouvelle facture
          </button>
        }
      />

      {showForm && <FactureForm onClose={() => { setShowForm(false); loadFactures() }} />}

      <div className="bg-card-bg border border-card-border rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-muted">Chargement...</div>
        ) : factures.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-lg font-medium text-muted">Aucune facture importée</p>
            <p className="text-sm text-muted mt-1">Cliquez sur &laquo; Nouvelle facture &raquo; pour commencer</p>
          </div>
        ) : (
          <table className="w-full">
            <thead>
              <tr className="border-b border-card-border bg-table-header-bg">
                <th className="text-left px-6 py-3 text-sm font-medium text-muted">Date</th>
                <th className="text-left px-6 py-3 text-sm font-medium text-muted">N° Facture</th>
                <th className="text-left px-6 py-3 text-sm font-medium text-muted">Fournisseur</th>
                <th className="text-right px-6 py-3 text-sm font-medium text-muted">Montant HT</th>
                <th className="text-right px-6 py-3 text-sm font-medium text-muted">Montant TTC</th>
                <th className="text-left px-6 py-3 text-sm font-medium text-muted">Statut</th>
                <th className="px-6 py-3"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-card-border">
              {factures.map((f) => (
                <tr key={f.id} className="hover:bg-table-header-bg transition-colors">
                  <td className="px-6 py-4 text-sm">
                    {new Date(f.date_facture).toLocaleDateString('fr-FR')}
                  </td>
                  <td className="px-6 py-4 text-sm font-mono">{f.numero ?? '—'}</td>
                  <td className="px-6 py-4 text-sm font-medium">
                    {(f as Facture & { fournisseur?: { nom: string } }).fournisseur?.nom ?? '—'}
                  </td>
                  <td className="px-6 py-4 text-sm text-right">
                    {f.montant_ht != null ? `${f.montant_ht.toFixed(2)}€` : '—'}
                  </td>
                  <td className="px-6 py-4 text-sm text-right">
                    {f.montant_ttc != null ? `${f.montant_ttc.toFixed(2)}€` : '—'}
                  </td>
                  <td className="px-6 py-4">
                    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                      f.statut === 'validée' ? 'bg-success-light text-success' :
                      f.statut === 'en_attente' ? 'bg-warning-light text-warning' :
                      'bg-gray-100 text-gray-600'
                    }`}>
                      {f.statut ?? 'brouillon'}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-right">
                    <Link href={`/factures/${f.id}`} className="text-sm text-accent hover:underline">
                      Détail
                    </Link>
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

function FactureForm({ onClose }: { onClose: () => void }) {
  const [fournisseurs, setFournisseurs] = useState<{ id: string; nom: string }[]>([])
  const [fournisseurId, setFournisseurId] = useState('')
  const [dateFacture, setDateFacture] = useState(new Date().toISOString().split('T')[0])
  const [numeroFacture, setNumeroFacture] = useState('')
  const [lignes, setLignes] = useState([{ designation: '', quantite: 1, unite: 'kg', prix_unitaire: 0 }])
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    supabase.from('fournisseurs').select('id, nom').order('nom').then(({ data }) => {
      setFournisseurs(data ?? [])
    })
  }, [])

  function addLigne() {
    setLignes([...lignes, { designation: '', quantite: 1, unite: 'kg', prix_unitaire: 0 }])
  }

  function updateLigne(index: number, field: string, value: string | number) {
    const updated = [...lignes]
    updated[index] = { ...updated[index], [field]: value }
    setLignes(updated)
  }

  function removeLigne(index: number) {
    if (lignes.length > 1) setLignes(lignes.filter((_, i) => i !== index))
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!fournisseurId || !dateFacture) return
    setSaving(true)

    const montantHt = lignes.reduce((sum, l) => sum + l.quantite * l.prix_unitaire, 0)

    // Get fournisseur name for the facture
    const selectedFournisseur = fournisseurs.find(f => f.id === fournisseurId)

    const { data: facture, error } = await supabase
      .from('factures')
      .insert({
        fournisseur_id: fournisseurId,
        fournisseur_nom: selectedFournisseur?.nom ?? null,
        date_facture: dateFacture,
        numero: numeroFacture || null,
        montant_ht: montantHt,
        montant_ttc: montantHt * 1.2,
        source: 'manual',
        statut: 'importée',
      })
      .select()
      .single()

    if (error || !facture) {
      alert('Erreur lors de la création de la facture: ' + (error?.message ?? ''))
      setSaving(false)
      return
    }

    // Insert lignes
    const lignesData = lignes
      .filter(l => l.designation && l.prix_unitaire > 0)
      .map(l => ({
        facture_id: facture.id,
        designation: l.designation,
        quantite: l.quantite,
        unite: l.unite,
        prix_unitaire: l.prix_unitaire,
        montant_ht: l.quantite * l.prix_unitaire,
      }))

    if (lignesData.length > 0) {
      await supabase.from('lignes_facture').insert(lignesData)

      // Update historique_prix for each line
      for (const ligne of lignesData) {
        // Try to find or create product
        let { data: produit } = await supabase
          .from('produits')
          .select('id, dernier_prix')
          .eq('nom', ligne.designation)
          .eq('fournisseur_id', fournisseurId)
          .single()

        if (!produit) {
          const { data: newProduit } = await supabase
            .from('produits')
            .insert({
              nom: ligne.designation,
              categorie: 'Non catégorisé',
              fournisseur_id: fournisseurId,
              unite: ligne.unite,
              dernier_prix: ligne.prix_unitaire,
              date_dernier_prix: dateFacture,
            })
            .select('id, dernier_prix')
            .single()
          produit = newProduit
        }

        if (produit) {
          // Check for price change
          const ancienPrix = produit.dernier_prix

          // Insert new price point
          await supabase.from('historique_prix').insert({
            produit_id: produit.id,
            fournisseur_id: fournisseurId,
            prix: ligne.prix_unitaire,
            date_prix: dateFacture,
            facture_id: facture.id,
          })

          // Create alert if price changed
          if (ancienPrix != null && ancienPrix !== ligne.prix_unitaire) {
            const variation = ((ligne.prix_unitaire - ancienPrix) / ancienPrix) * 100
            await supabase.from('alertes_prix').insert({
              produit_id: produit.id,
              fournisseur_id: fournisseurId,
              ancien_prix: ancienPrix,
              nouveau_prix: ligne.prix_unitaire,
              variation_pct: parseFloat(variation.toFixed(2)),
              date_detection: dateFacture,
              vue: false,
            })
          }

          // Update product price
          await supabase
            .from('produits')
            .update({
              dernier_prix: ligne.prix_unitaire,
              prix_precedent: ancienPrix,
              date_dernier_prix: dateFacture,
            })
            .eq('id', produit.id)
        }
      }
    }

    setSaving(false)
    onClose()
  }

  return (
    <div className="bg-card-bg border border-card-border rounded-xl p-6 mb-8">
      <h2 className="text-lg font-semibold mb-4">Nouvelle facture</h2>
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
              value={dateFacture}
              onChange={(e) => setDateFacture(e.target.value)}
              className="w-full border border-card-border rounded-lg px-3 py-2 text-sm"
              required
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-muted mb-1">N° Facture</label>
            <input
              type="text"
              value={numeroFacture}
              onChange={(e) => setNumeroFacture(e.target.value)}
              className="w-full border border-card-border rounded-lg px-3 py-2 text-sm"
              placeholder="Optionnel"
            />
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-2">
            <label className="text-sm font-medium text-muted">Lignes de facture</label>
            <button type="button" onClick={addLigne} className="text-sm text-accent hover:underline">
              + Ajouter une ligne
            </button>
          </div>
          <div className="space-y-2">
            {lignes.map((ligne, i) => (
              <div key={i} className="grid grid-cols-12 gap-2 items-center">
                <input
                  type="text"
                  value={ligne.designation}
                  onChange={(e) => updateLigne(i, 'designation', e.target.value)}
                  placeholder="Désignation"
                  className="col-span-5 border border-card-border rounded-lg px-3 py-2 text-sm"
                  required
                />
                <input
                  type="number"
                  value={ligne.quantite}
                  onChange={(e) => updateLigne(i, 'quantite', parseFloat(e.target.value))}
                  placeholder="Qté"
                  className="col-span-2 border border-card-border rounded-lg px-3 py-2 text-sm"
                  min="0"
                  step="0.01"
                  required
                />
                <select
                  value={ligne.unite}
                  onChange={(e) => updateLigne(i, 'unite', e.target.value)}
                  className="col-span-2 border border-card-border rounded-lg px-3 py-2 text-sm"
                >
                  <option value="kg">kg</option>
                  <option value="L">L</option>
                  <option value="pce">pièce</option>
                  <option value="bt">bouteille</option>
                  <option value="lot">lot</option>
                </select>
                <input
                  type="number"
                  value={ligne.prix_unitaire}
                  onChange={(e) => updateLigne(i, 'prix_unitaire', parseFloat(e.target.value))}
                  placeholder="Prix HT"
                  className="col-span-2 border border-card-border rounded-lg px-3 py-2 text-sm"
                  min="0"
                  step="0.01"
                  required
                />
                <button
                  type="button"
                  onClick={() => removeLigne(i)}
                  className="col-span-1 text-danger hover:text-danger/70 text-center"
                  title="Supprimer"
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-card-border">
          <p className="text-sm text-muted">
            Total HT : <span className="font-semibold text-foreground">
              {lignes.reduce((sum, l) => sum + l.quantite * l.prix_unitaire, 0).toFixed(2)}€
            </span>
          </p>
          <div className="flex gap-3">
            <button type="button" onClick={onClose} className="px-4 py-2 text-sm text-muted hover:text-foreground">
              Annuler
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 bg-accent text-white rounded-lg text-sm font-medium hover:bg-accent/90 disabled:opacity-50"
            >
              {saving ? 'Enregistrement...' : 'Enregistrer la facture'}
            </button>
          </div>
        </div>
      </form>
    </div>
  )
}
