'use client'

import { useState, useRef } from 'react'
import Link from 'next/link'
import { PageHeader } from '@/components/page-header'
import { LoadingSpinner } from '@/components/loading-spinner'

interface ImportStats {
  lignes_importees: number
  erreurs: number
  produits: number
  mois: string[]
  ca_total_ttc: number
}

export default function ImportPage() {
  const [tab, setTab] = useState<'cashpad' | 'inventaire' | 'facture'>('cashpad')
  const [uploading, setUploading] = useState(false)
  const [result, setResult] = useState<{ success: boolean; stats?: ImportStats; error?: string } | null>(null)
  const [dragOver, setDragOver] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const invFileRef = useRef<HTMLInputElement>(null)
  const [invResult, setInvResult] = useState<{ success: boolean; stats?: { total_produits: number; crees: number; mis_a_jour: number; matches_cashpad: number; fournisseurs: string[] }; matches?: { inventaire: string; cashpad: string; prix_achat: number }[]; error?: string } | null>(null)
  const [invUploading, setInvUploading] = useState(false)

  async function handleInvUpload(file: File) {
    setInvUploading(true)
    setInvResult(null)
    const formData = new FormData()
    formData.append('file', file)
    const res = await fetch('/api/inventaire', { method: 'POST', body: formData })
    const data = await res.json()
    if (res.ok) {
      setInvResult({ success: true, stats: data.stats, matches: data.matches })
    } else {
      setInvResult({ success: false, error: data.error })
    }
    setInvUploading(false)
  }

  // Facture scan state
  const [scanFile, setScanFile] = useState<File | null>(null)
  const [scanPreview, setScanPreview] = useState<string | null>(null)
  const [scanning, setScanning] = useState(false)
  const [scanResult, setScanResult] = useState<{
    fournisseur: string
    date_facture: string
    numero: string
    lignes: { designation: string; quantite: number; unite: string; prix_unitaire: number; montant_ht: number }[]
  } | null>(null)
  const [scanError, setScanError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const scanFileRef = useRef<HTMLInputElement>(null)
  const cameraRef = useRef<HTMLInputElement>(null)

  async function handleUpload(file: File) {
    setUploading(true)
    setResult(null)
    const formData = new FormData()
    formData.append('file', file)

    const res = await fetch('/api/cashpad/import-csv', { method: 'POST', body: formData })
    const data = await res.json()

    if (res.ok) {
      setResult({ success: true, stats: data.stats })
    } else {
      setResult({ success: false, error: data.error })
    }
    setUploading(false)
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault()
    setDragOver(false)
    const file = e.dataTransfer.files[0]
    if (file) handleUpload(file)
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (file) handleUpload(file)
  }

  // Facture scan handlers
  function handleScanFile(file: File) {
    setScanFile(file)
    setScanResult(null)
    setScanError(null)
    setSaved(false)
    if (file.type.startsWith('image/')) {
      const reader = new FileReader()
      reader.onload = (e) => setScanPreview(e.target?.result as string)
      reader.readAsDataURL(file)
    } else {
      setScanPreview(null)
    }
  }

  async function handleScan() {
    if (!scanFile) return
    setScanning(true)
    setScanError(null)

    const formData = new FormData()
    formData.append('file', scanFile)

    const res = await fetch('/api/factures/scan', { method: 'POST', body: formData })
    const data = await res.json()

    if (res.ok && data.success) {
      setScanResult(data.facture)
    } else {
      setScanError(data.error || 'Erreur lors du scan')
    }
    setScanning(false)
  }

  async function handleSaveScan() {
    if (!scanResult) return
    setSaving(true)

    const res = await fetch('/api/factures/scan', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(scanResult),
    })

    if (res.ok) {
      setSaved(true)
    } else {
      const data = await res.json()
      setScanError(data.error || 'Erreur lors de l\'enregistrement')
    }
    setSaving(false)
  }

  return (
    <div>
      <PageHeader
        title="Importer des données"
        description="Cashpad, scan de factures, ou connexion Gmail"
      />

      {/* Tabs */}
      <div className="flex gap-1 mb-6 bg-gray-100 rounded-lg p-1 w-fit">
        <button
          onClick={() => setTab('cashpad')}
          className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
            tab === 'cashpad' ? 'bg-white shadow-sm' : 'text-muted hover:text-foreground'
          }`}
        >
          Cashpad (ventes)
        </button>
        <button
          onClick={() => setTab('inventaire')}
          className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
            tab === 'inventaire' ? 'bg-white shadow-sm' : 'text-muted hover:text-foreground'
          }`}
        >
          Inventaire
        </button>
        <button
          onClick={() => setTab('facture')}
          className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
            tab === 'facture' ? 'bg-white shadow-sm' : 'text-muted hover:text-foreground'
          }`}
        >
          Scan facture
        </button>
      </div>

      {tab === 'inventaire' ? (
        <div>
          <div
            className={`border-2 border-dashed rounded-xl p-12 text-center transition-colors ${
              dragOver ? 'border-accent bg-accent-light' : 'border-card-border'
            }`}
            onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => { e.preventDefault(); setDragOver(false); const f = e.dataTransfer.files[0]; if (f) handleInvUpload(f) }}
          >
            <div className="mb-4">
              <svg className="w-12 h-12 mx-auto text-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M20.25 7.5l-.625 10.632a2.25 2.25 0 01-2.247 2.118H6.622a2.25 2.25 0 01-2.247-2.118L3.75 7.5M10 11.25h4M3.375 7.5h17.25c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125z" />
              </svg>
            </div>
            {invUploading && <LoadingSpinner message="Import en cours..." subMessage="Matching IA avec les produits Cashpad" />}
            {!invUploading && <p className="text-lg font-medium mb-1">Glissez votre fichier inventaire ici</p>}
            <p className="text-sm text-muted mb-4">Format : .xlsx — relie les prix d'achat aux produits Cashpad</p>
            <button
              onClick={() => invFileRef.current?.click()}
              disabled={invUploading}
              className="px-4 py-2 bg-accent text-white rounded-lg text-sm font-medium hover:bg-accent/90 disabled:opacity-50"
            >
              {invUploading ? 'Import en cours...' : 'Choisir un fichier'}
            </button>
            <input ref={invFileRef} type="file" accept=".xlsx,.xls" onChange={(e) => { const f = e.target.files?.[0]; if (f) handleInvUpload(f) }} className="hidden" />
          </div>

          {invResult && (
            <div className={`mt-6 rounded-xl p-6 ${invResult.success ? 'bg-success-light border border-success/20' : 'bg-danger-light border border-danger/20'}`}>
              {invResult.success && invResult.stats ? (
                <div>
                  <h3 className="text-lg font-semibold text-success mb-4">Inventaire importé</h3>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-4">
                    <div>
                      <p className="text-sm text-muted">Produits trouvés</p>
                      <p className="text-xl font-bold">{invResult.stats.total_produits}</p>
                    </div>
                    <div>
                      <p className="text-sm text-muted">Créés</p>
                      <p className="text-xl font-bold">{invResult.stats.crees}</p>
                    </div>
                    <div>
                      <p className="text-sm text-muted">Mis à jour</p>
                      <p className="text-xl font-bold">{invResult.stats.mis_a_jour}</p>
                    </div>
                    <div>
                      <p className="text-sm text-muted">Matchés avec Cashpad</p>
                      <p className="text-xl font-bold text-success">{invResult.stats.matches_cashpad}</p>
                    </div>
                  </div>

                  {invResult.matches && invResult.matches.length > 0 && (
                    <div className="mt-4">
                      <h4 className="font-medium text-sm mb-2">Correspondances trouvées :</h4>
                      <div className="bg-white rounded-lg overflow-hidden border border-card-border">
                        <table className="w-full text-sm">
                          <thead>
                            <tr className="border-b border-card-border bg-table-header-bg">
                              <th className="text-left px-4 py-2 text-muted">Inventaire</th>
                              <th className="text-left px-4 py-2 text-muted">Cashpad</th>
                              <th className="text-right px-4 py-2 text-muted">Prix achat HT</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-card-border">
                            {invResult.matches.map((m, i) => (
                              <tr key={i}>
                                <td className="px-4 py-2">{m.inventaire}</td>
                                <td className="px-4 py-2 text-accent">{m.cashpad}</td>
                                <td className="px-4 py-2 text-right font-mono">{m.prix_achat.toFixed(2)}€</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  <div className="mt-4">
                    <Link href="/marges" className="px-4 py-2 bg-accent text-white rounded-lg text-sm font-medium hover:bg-accent/90">
                      Voir les marges
                    </Link>
                  </div>
                </div>
              ) : (
                <div>
                  <h3 className="text-lg font-semibold text-danger">Erreur</h3>
                  <p className="text-sm mt-1">{invResult.error}</p>
                </div>
              )}
            </div>
          )}
        </div>
      ) : tab === 'cashpad' ? (
        <div>
          {/* Upload zone */}
          <div
            className={`border-2 border-dashed rounded-xl p-12 text-center transition-colors ${
              dragOver ? 'border-accent bg-accent-light' : 'border-card-border'
            }`}
            onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
            onDragLeave={() => setDragOver(false)}
            onDrop={handleDrop}
          >
            <div className="mb-4">
              <svg className="w-12 h-12 mx-auto text-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5" />
              </svg>
            </div>
            <p className="text-lg font-medium mb-1">
              {uploading ? 'Import en cours...' : 'Glissez votre export Cashpad ici'}
            </p>
            <p className="text-sm text-muted mb-4">Format accepté : .xlsx (Excel)</p>
            <button
              onClick={() => fileRef.current?.click()}
              disabled={uploading}
              className="px-4 py-2 bg-accent text-white rounded-lg text-sm font-medium hover:bg-accent/90 disabled:opacity-50"
            >
              {uploading ? 'Import en cours...' : 'Choisir un fichier'}
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleFileChange}
              className="hidden"
            />
          </div>

          {/* Result */}
          {result && (
            <div className={`mt-6 rounded-xl p-6 ${result.success ? 'bg-success-light border border-success/20' : 'bg-danger-light border border-danger/20'}`}>
              {result.success && result.stats ? (
                <div>
                  <h3 className="text-lg font-semibold text-success mb-4">Import réussi</h3>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-4">
                    <div>
                      <p className="text-sm text-muted">Lignes importées</p>
                      <p className="text-xl font-bold">{result.stats.lignes_importees}</p>
                    </div>
                    <div>
                      <p className="text-sm text-muted">Produits</p>
                      <p className="text-xl font-bold">{result.stats.produits}</p>
                    </div>
                    <div>
                      <p className="text-sm text-muted">Mois couverts</p>
                      <p className="text-xl font-bold">{result.stats.mois.length}</p>
                    </div>
                    <div>
                      <p className="text-sm text-muted">CA Total TTC</p>
                      <p className="text-xl font-bold text-success">
                        {result.stats.ca_total_ttc.toLocaleString('fr-FR')}€
                      </p>
                    </div>
                  </div>
                  <p className="text-sm text-muted">
                    Période : {result.stats.mois[0]} → {result.stats.mois[result.stats.mois.length - 1]}
                  </p>
                  <div className="mt-4 flex gap-3">
                    <Link href="/marges" className="px-4 py-2 bg-accent text-white rounded-lg text-sm font-medium hover:bg-accent/90">
                      Voir les marges
                    </Link>
                    <Link href="/pnl" className="px-4 py-2 border border-card-border rounded-lg text-sm font-medium hover:bg-gray-50">
                      Voir le P&L
                    </Link>
                  </div>
                </div>
              ) : (
                <div>
                  <h3 className="text-lg font-semibold text-danger">Erreur d'import</h3>
                  <p className="text-sm mt-1">{result.error}</p>
                </div>
              )}
            </div>
          )}

          {/* Instructions */}
          <div className="mt-6 bg-card-bg border border-card-border rounded-xl p-6">
            <h3 className="font-semibold mb-2">Comment exporter depuis Cashpad ?</h3>
            <ol className="text-sm text-muted space-y-1 list-decimal list-inside">
              <li>Connectez-vous au back-office Cashpad</li>
              <li>Allez dans Statistiques → Ventes par produit</li>
              <li>Sélectionnez la période souhaitée</li>
              <li>Cliquez sur Exporter → Excel (.xlsx)</li>
              <li>Glissez le fichier ici</li>
            </ol>
          </div>
        </div>
      ) : (
        /* Facture scan tab */
        <div>
          {/* Upload zone for facture */}
          {!scanFile && (
            <div
              className={`border-2 border-dashed rounded-xl p-12 text-center transition-colors ${
                dragOver ? 'border-accent bg-accent-light' : 'border-card-border'
              }`}
              onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault()
                setDragOver(false)
                const file = e.dataTransfer.files[0]
                if (file) handleScanFile(file)
              }}
            >
              <div className="mb-4">
                <svg className="w-12 h-12 mx-auto text-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6.827 6.175A2.31 2.31 0 015.186 7.23c-.38.054-.757.112-1.134.175C2.999 7.58 2.25 8.507 2.25 9.574V18a2.25 2.25 0 002.25 2.25h15A2.25 2.25 0 0021.75 18V9.574c0-1.067-.75-1.994-1.802-2.169a47.865 47.865 0 00-1.134-.175 2.31 2.31 0 01-1.64-1.055l-.822-1.316a2.192 2.192 0 00-1.736-1.039 48.774 48.774 0 00-5.232 0 2.192 2.192 0 00-1.736 1.039l-.821 1.316z" />
                  <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 12.75a4.5 4.5 0 11-9 0 4.5 4.5 0 019 0zM18.75 10.5h.008v.008h-.008V10.5z" />
                </svg>
              </div>
              <p className="text-lg font-medium mb-1">Scannez une facture fournisseur</p>
              <p className="text-sm text-muted mb-4">Photo, PDF — l'IA extrait les données automatiquement</p>
              <div className="flex gap-3 justify-center">
                <button
                  onClick={() => scanFileRef.current?.click()}
                  className="px-4 py-2 bg-accent text-white rounded-lg text-sm font-medium hover:bg-accent/90"
                >
                  Choisir un fichier
                </button>
                <button
                  onClick={() => cameraRef.current?.click()}
                  className="px-4 py-2 border border-accent text-accent rounded-lg text-sm font-medium hover:bg-accent-light"
                >
                  Prendre en photo
                </button>
              </div>
              <input
                ref={scanFileRef}
                type="file"
                accept="image/*,.pdf"
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  if (file) handleScanFile(file)
                }}
                className="hidden"
              />
              <input
                ref={cameraRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  if (file) handleScanFile(file)
                }}
                className="hidden"
              />
            </div>
          )}

          {/* File selected — show preview + scan button */}
          {scanFile && !scanResult && !saved && (
            <div className="bg-card-bg border border-card-border rounded-xl p-6">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="font-semibold">{scanFile.name}</h3>
                  <p className="text-sm text-muted">{(scanFile.size / 1024).toFixed(0)} Ko</p>
                </div>
                <button
                  onClick={() => { setScanFile(null); setScanPreview(null); setScanError(null) }}
                  className="text-sm text-muted hover:text-foreground"
                >
                  Changer de fichier
                </button>
              </div>
              {scanPreview && (
                <img src={scanPreview} alt="Aperçu facture" className="max-h-64 rounded-lg border border-card-border mb-4 mx-auto" />
              )}
              {scanError && (
                <div className="bg-danger-light border border-danger/20 rounded-lg p-3 mb-4">
                  <p className="text-sm text-danger">{scanError}</p>
                </div>
              )}
              {scanning ? (
                <LoadingSpinner message="Analyse IA en cours..." subMessage="Extraction des lignes de facture" />
              ) : (
                <button
                  onClick={handleScan}
                  className="w-full px-4 py-3 bg-accent text-white rounded-lg font-medium hover:bg-accent/90"
                >
                  Scanner avec l'IA
                </button>
              )}
            </div>
          )}

          {/* Scan result — validation form */}
          {scanResult && !saved && (
            <div className="bg-card-bg border border-card-border rounded-xl p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-semibold">Résultat du scan</h3>
                <span className="text-xs bg-success-light text-success px-2 py-1 rounded-full">Extrait par IA</span>
              </div>

              <div className="grid grid-cols-3 gap-4 mb-6">
                <div>
                  <label className="block text-sm font-medium text-muted mb-1">Fournisseur</label>
                  <input
                    type="text"
                    value={scanResult.fournisseur}
                    onChange={(e) => setScanResult({ ...scanResult, fournisseur: e.target.value })}
                    className="w-full border border-card-border rounded-lg px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-muted mb-1">Date</label>
                  <input
                    type="date"
                    value={scanResult.date_facture}
                    onChange={(e) => setScanResult({ ...scanResult, date_facture: e.target.value })}
                    className="w-full border border-card-border rounded-lg px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-muted mb-1">N° Facture</label>
                  <input
                    type="text"
                    value={scanResult.numero}
                    onChange={(e) => setScanResult({ ...scanResult, numero: e.target.value })}
                    className="w-full border border-card-border rounded-lg px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <table className="w-full mb-4">
                <thead>
                  <tr className="border-b border-card-border bg-table-header-bg">
                    <th className="text-left px-3 py-2 text-sm font-medium text-muted">Désignation</th>
                    <th className="text-right px-3 py-2 text-sm font-medium text-muted">Qté</th>
                    <th className="text-left px-3 py-2 text-sm font-medium text-muted">Unité</th>
                    <th className="text-right px-3 py-2 text-sm font-medium text-muted">PU HT</th>
                    <th className="text-right px-3 py-2 text-sm font-medium text-muted">Montant HT</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-card-border">
                  {scanResult.lignes.map((l, i) => (
                    <tr key={i}>
                      <td className="px-3 py-2 text-sm">{l.designation}</td>
                      <td className="px-3 py-2 text-sm text-right">{l.quantite}</td>
                      <td className="px-3 py-2 text-sm">{l.unite}</td>
                      <td className="px-3 py-2 text-sm text-right">{l.prix_unitaire.toFixed(2)}€</td>
                      <td className="px-3 py-2 text-sm text-right font-medium">{l.montant_ht.toFixed(2)}€</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-card-border">
                    <td colSpan={4} className="px-3 py-2 text-right text-sm font-medium">Total HT</td>
                    <td className="px-3 py-2 text-right font-bold">
                      {scanResult.lignes.reduce((s, l) => s + l.montant_ht, 0).toFixed(2)}€
                    </td>
                  </tr>
                </tfoot>
              </table>

              {scanError && (
                <div className="bg-danger-light border border-danger/20 rounded-lg p-3 mb-4">
                  <p className="text-sm text-danger">{scanError}</p>
                </div>
              )}

              <div className="flex justify-between">
                <button
                  onClick={() => { setScanFile(null); setScanPreview(null); setScanResult(null); setScanError(null) }}
                  className="px-4 py-2 text-sm text-muted hover:text-foreground"
                >
                  Recommencer
                </button>
                <button
                  onClick={handleSaveScan}
                  disabled={saving}
                  className="px-6 py-2 bg-success text-white rounded-lg font-medium hover:bg-success/90 disabled:opacity-50"
                >
                  {saving ? 'Enregistrement...' : 'Valider et enregistrer'}
                </button>
              </div>
            </div>
          )}

          {/* Success */}
          {saved && (
            <div className="bg-success-light border border-success/20 rounded-xl p-6 text-center">
              <h3 className="text-lg font-semibold text-success mb-2">Facture enregistrée</h3>
              <p className="text-sm text-muted mb-4">La facture, les produits et l'historique des prix ont été mis à jour.</p>
              <div className="flex gap-3 justify-center">
                <button
                  onClick={() => { setScanFile(null); setScanPreview(null); setScanResult(null); setScanError(null); setSaved(false) }}
                  className="px-4 py-2 bg-accent text-white rounded-lg text-sm font-medium hover:bg-accent/90"
                >
                  Scanner une autre facture
                </button>
                <Link href="/factures" className="px-4 py-2 border border-card-border rounded-lg text-sm font-medium hover:bg-gray-50">
                  Voir les factures
                </Link>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
