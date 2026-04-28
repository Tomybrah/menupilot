'use client'

import { Suspense, useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { PageHeader } from '@/components/page-header'
import { LoadingSpinner } from '@/components/loading-spinner'

export default function SettingsPage() {
  return (
    <Suspense fallback={<LoadingSpinner message="Chargement..." />}>
      <SettingsContent />
    </Suspense>
  )
}

function SettingsContent() {
  const searchParams = useSearchParams()
  const [gmailStatus, setGmailStatus] = useState<'disconnected' | 'connected' | 'checking'>('checking')
  const [gmailAuthUrl, setGmailAuthUrl] = useState<string | null>(null)
  const [gmailConfigured, setGmailConfigured] = useState(false)
  const [gmailEmails, setGmailEmails] = useState<{ id: string; from: string; subject: string; date: string; snippet?: string; attachments?: { id: string; filename: string }[] }[]>([])
  const [scanning, setScanning] = useState(false)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [importing, setImporting] = useState(false)
  const [importResults, setImportResults] = useState<{ factures: { fournisseur: string; date_facture: string; numero: string; lignes: unknown[]; emailId?: string }[]; errors: number } | null>(null)
  const [saving, setSaving] = useState(false)
  const [daysFilter, setDaysFilter] = useState(30)

  useEffect(() => {
    // Check for OAuth callback
    const connected = searchParams.get('gmail_connected')
    const tokens = searchParams.get('tokens')
    const error = searchParams.get('gmail_error')

    if (connected === 'true' && tokens) {
      localStorage.setItem('gmail_tokens', decodeURIComponent(tokens))
      setGmailStatus('connected')
      // Clean URL
      window.history.replaceState({}, '', '/settings')
      return
    }

    if (error) {
      alert('Erreur Gmail: ' + decodeURIComponent(error))
      window.history.replaceState({}, '', '/settings')
    }

    // Check if already connected
    const saved = localStorage.getItem('gmail_tokens')
    if (saved) {
      setGmailStatus('connected')
    } else {
      setGmailStatus('disconnected')
    }

    // Get auth URL
    fetch('/api/gmail').then(r => r.json()).then(data => {
      setGmailConfigured(data.configured)
      if (data.authUrl) setGmailAuthUrl(data.authUrl)
    })
  }, [searchParams])

  async function scanGmail() {
    setScanning(true)
    setImportResults(null)
    setSelected(new Set())
    const tokens = localStorage.getItem('gmail_tokens')
    if (!tokens) return

    const res = await fetch('/api/gmail', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tokens: JSON.parse(tokens), days: daysFilter }),
    })
    const data = await res.json()
    if (data.emails) setGmailEmails(data.emails)
    else alert(data.error || 'Erreur')
    setScanning(false)
  }

  function toggleSelect(id: string) {
    const next = new Set(selected)
    if (next.has(id)) next.delete(id); else next.add(id)
    setSelected(next)
  }

  function toggleSelectAll() {
    if (selected.size === gmailEmails.length) setSelected(new Set())
    else setSelected(new Set(gmailEmails.map(e => e.id)))
  }

  async function importSelected() {
    if (selected.size === 0) return
    setImporting(true)
    const tokens = localStorage.getItem('gmail_tokens')
    if (!tokens) return

    const res = await fetch('/api/gmail/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tokens: JSON.parse(tokens), emailIds: [...selected] }),
    })
    const data = await res.json()
    if (data.results) {
      const factures = data.results.filter((r: { success: boolean }) => r.success).map((r: { facture: unknown; emailId: string }) => ({ ...(r.facture as object), emailId: r.emailId }))
      const errors = data.results.filter((r: { success: boolean }) => !r.success).length
      setImportResults({ factures, errors })
    } else {
      alert(data.error || 'Erreur')
    }
    setImporting(false)
  }

  async function saveFactures() {
    if (!importResults) return
    setSaving(true)
    const res = await fetch('/api/gmail/import', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ factures: importResults.factures }),
    })
    const data = await res.json()
    if (data.success) {
      alert(`${data.saved} facture(s) enregistrée(s) !`)
      setImportResults(null)
      setGmailEmails([])
      setSelected(new Set())
    } else {
      alert(data.error || 'Erreur')
    }
    setSaving(false)
  }

  function disconnectGmail() {
    localStorage.removeItem('gmail_tokens')
    setGmailStatus('disconnected')
    setGmailEmails([])
    setSelected(new Set())
    setImportResults(null)
  }

  return (
    <div>
      <PageHeader title="Paramètres" description="Connexions et configuration" />

      {/* Gmail */}
      <div className="bg-card-bg border border-card-border rounded-xl p-6 mb-6">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-danger-light rounded-lg flex items-center justify-center">
              <svg className="w-6 h-6 text-danger" viewBox="0 0 24 24" fill="currentColor">
                <path d="M20 18h-2V9.25L12 13 6 9.25V18H4V6h1.2l6.8 4.25L18.8 6H20m0-2H4c-1.11 0-2 .89-2 2v12a2 2 0 002 2h16a2 2 0 002-2V6a2 2 0 00-2-2z"/>
              </svg>
            </div>
            <div>
              <h3 className="font-semibold">Gmail — Import factures</h3>
              <p className="text-sm text-muted">Scan automatique des emails fournisseurs pour trouver les factures PDF</p>
            </div>
          </div>
          <span className={`px-2.5 py-1 rounded-full text-xs font-medium ${
            gmailStatus === 'connected' ? 'bg-success-light text-success' :
            gmailStatus === 'checking' ? 'bg-warning-light text-warning' :
            'bg-card-border text-muted'
          }`}>
            {gmailStatus === 'connected' ? 'Connecté' : gmailStatus === 'checking' ? 'Vérification...' : 'Déconnecté'}
          </span>
        </div>

        {gmailStatus === 'connected' ? (
          <div>
            <div className="flex flex-wrap gap-3 mb-4 items-center">
              <div className="flex items-center gap-2">
                <label className="text-sm text-muted">Période :</label>
                <select value={daysFilter} onChange={e => setDaysFilter(parseInt(e.target.value))} className="border border-card-border rounded-lg px-2 py-1.5 text-sm bg-card-bg">
                  <option value={7}>7 jours</option>
                  <option value={30}>30 jours</option>
                  <option value={90}>3 mois</option>
                  <option value={365}>1 an</option>
                </select>
              </div>
              <button
                onClick={scanGmail}
                disabled={scanning}
                className="px-4 py-2 bg-accent text-white rounded-lg text-sm font-medium hover:bg-accent/90 disabled:opacity-50"
              >
                {scanning ? 'Scan en cours...' : 'Scanner les emails'}
              </button>
              <button
                onClick={disconnectGmail}
                className="px-4 py-2 border border-danger text-danger rounded-lg text-sm font-medium hover:bg-danger-light ml-auto"
              >
                Déconnecter
              </button>
            </div>

            {scanning && <LoadingSpinner message="Recherche des factures dans Gmail..." />}
            {importing && <LoadingSpinner message={`Analyse IA de ${selected.size} facture(s)...`} subMessage="Extraction des lignes et prix" />}

            {/* Résultats du scan — cocher à importer */}
            {!importing && !importResults && gmailEmails.length > 0 && (
              <div>
                <div className="flex items-center justify-between mb-3">
                  <p className="text-sm text-muted">{gmailEmails.length} email(s) trouvé(s) avec pièce jointe PDF</p>
                  <div className="flex gap-2">
                    <button onClick={toggleSelectAll} className="px-3 py-1.5 text-sm border border-card-border rounded-lg hover:bg-hover-bg">
                      {selected.size === gmailEmails.length ? 'Tout désélectionner' : 'Tout sélectionner'}
                    </button>
                    <button
                      onClick={importSelected}
                      disabled={selected.size === 0}
                      className="px-4 py-1.5 bg-accent text-white rounded-lg text-sm font-medium hover:bg-accent/90 disabled:opacity-50"
                    >
                      Importer avec l&apos;IA ({selected.size})
                    </button>
                  </div>
                </div>
                <div className="border border-card-border rounded-lg overflow-hidden">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="bg-table-header-bg border-b border-card-border">
                        <th className="w-10 px-3 py-2">
                          <input type="checkbox" checked={selected.size === gmailEmails.length && gmailEmails.length > 0} onChange={toggleSelectAll} />
                        </th>
                        <th className="text-left px-3 py-2 text-muted">Date</th>
                        <th className="text-left px-3 py-2 text-muted">De</th>
                        <th className="text-left px-3 py-2 text-muted">Sujet</th>
                        <th className="text-left px-3 py-2 text-muted">PDF</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-card-border">
                      {gmailEmails.map(e => (
                        <tr key={e.id} className={`hover:bg-hover-bg cursor-pointer ${selected.has(e.id) ? 'bg-accent-light' : ''}`} onClick={() => toggleSelect(e.id)}>
                          <td className="px-3 py-2">
                            <input type="checkbox" checked={selected.has(e.id)} onChange={() => toggleSelect(e.id)} onClick={ev => ev.stopPropagation()} />
                          </td>
                          <td className="px-3 py-2 text-muted whitespace-nowrap">{e.date ? new Date(e.date).toLocaleDateString('fr-FR') : '—'}</td>
                          <td className="px-3 py-2 whitespace-nowrap">{e.from.split('<')[0].trim().replace(/"/g, '')}</td>
                          <td className="px-3 py-2">{e.subject}</td>
                          <td className="px-3 py-2 text-xs text-muted">{e.attachments?.[0]?.filename ?? '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {!importing && !importResults && !scanning && gmailEmails.length === 0 && (
              <p className="text-sm text-muted text-center py-4">Cliquez sur &laquo; Scanner les emails &raquo; pour chercher vos factures dans Gmail</p>
            )}

            {/* Résultats de l'extraction IA — validation avant save */}
            {importResults && (
              <div>
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <p className="font-semibold text-sm">{importResults.factures.length} facture(s) extraite(s) par l&apos;IA</p>
                    {importResults.errors > 0 && <p className="text-xs text-danger">{importResults.errors} échec(s) d&apos;extraction</p>}
                  </div>
                  <div className="flex gap-2">
                    <button onClick={() => setImportResults(null)} className="px-3 py-1.5 text-sm border border-card-border rounded-lg hover:bg-hover-bg">Annuler</button>
                    <button onClick={saveFactures} disabled={saving} className="px-4 py-1.5 bg-success text-white rounded-lg text-sm font-medium hover:bg-success/90 disabled:opacity-50">
                      {saving ? 'Enregistrement...' : `Enregistrer les ${importResults.factures.length} factures`}
                    </button>
                  </div>
                </div>
                <div className="space-y-2 max-h-96 overflow-y-auto">
                  {importResults.factures.map((f, i) => (
                    <div key={i} className="border border-card-border rounded-lg p-3">
                      <div className="flex items-center justify-between mb-2">
                        <div>
                          <p className="font-medium text-sm">{f.fournisseur}</p>
                          <p className="text-xs text-muted">{f.date_facture} {f.numero ? `• N°${f.numero}` : ''}</p>
                        </div>
                        <p className="text-sm font-semibold">{f.lignes.length} ligne(s)</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : gmailConfigured ? (
          <a
            href={gmailAuthUrl ?? '#'}
            className="inline-flex px-4 py-2 bg-accent text-white rounded-lg text-sm font-medium hover:bg-accent/90"
          >
            Connecter Gmail
          </a>
        ) : (
          <div className="bg-warning-light border border-warning/20 rounded-lg p-4">
            <h4 className="font-medium text-warning text-sm mb-2">Configuration requise</h4>
            <p className="text-sm text-muted mb-3">Pour connecter Gmail, créez un projet Google Cloud et ajoutez les variables dans <code className="bg-card-border px-1 rounded">.env.local</code> :</p>
            <ol className="text-sm text-muted space-y-2 list-decimal list-inside">
              <li>Allez sur <a href="https://console.cloud.google.com" target="_blank" rel="noopener noreferrer" className="text-accent hover:underline">console.cloud.google.com</a></li>
              <li>Créez un projet &quot;Source Pilot&quot;</li>
              <li>Activez l&apos;API Gmail (APIs &amp; Services &rarr; Enable APIs)</li>
              <li>Créez des identifiants OAuth 2.0 (Credentials &rarr; Create Credentials &rarr; OAuth client ID)</li>
              <li>Type : Web application, redirect URI : <code className="bg-card-border px-1 rounded">http://localhost:3456/api/gmail/callback</code></li>
              <li>Copiez Client ID et Client Secret dans <code className="bg-card-border px-1 rounded">.env.local</code> :
                <pre className="mt-2 bg-card-border p-2 rounded text-xs">
{`GOOGLE_CLIENT_ID=xxx.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=GOCSPX-xxx
GOOGLE_REDIRECT_URI=http://localhost:3456/api/gmail/callback`}
                </pre>
              </li>
              <li>Relancez le serveur</li>
            </ol>
          </div>
        )}
      </div>

      {/* Anthropic API */}
      <div className="bg-card-bg border border-card-border rounded-xl p-6 mb-6">
        <div className="flex items-center gap-3 mb-2">
          <div className="w-10 h-10 bg-accent-light rounded-lg flex items-center justify-center">
            <svg className="w-6 h-6 text-accent" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09zM18.259 8.715L18 9.75l-.259-1.035a3.375 3.375 0 00-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 002.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 002.455 2.456L21.75 6l-1.036.259a3.375 3.375 0 00-2.455 2.456z" />
            </svg>
          </div>
          <div>
            <h3 className="font-semibold">Claude Vision — Scan factures</h3>
            <p className="text-sm text-muted">IA pour extraire les données des factures photo/PDF</p>
          </div>
        </div>
        <span className="inline-flex px-2.5 py-1 rounded-full text-xs font-medium bg-success-light text-success">Configuré</span>
      </div>

      {/* Cashpad */}
      <div className="bg-card-bg border border-card-border rounded-xl p-6">
        <div className="flex items-center gap-3 mb-2">
          <div className="w-10 h-10 bg-success-light rounded-lg flex items-center justify-center">
            <svg className="w-6 h-6 text-success" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 18.75a60.07 60.07 0 0115.797 2.101c.727.198 1.453-.342 1.453-1.096V18.75M3.75 4.5v.75A.75.75 0 013 6h-.75m0 0v-.375c0-.621.504-1.125 1.125-1.125H20.25M2.25 6v9m18-10.5v.75c0 .414.336.75.75.75h.75m-1.5-1.5h.375c.621 0 1.125.504 1.125 1.125v9.75c0 .621-.504 1.125-1.125 1.125h-.375m1.5-1.5H21a.75.75 0 00-.75.75v.75m0 0H3.75m0 0h-.375a1.125 1.125 0 01-1.125-1.125V15m1.5 1.5v-.75A.75.75 0 003 15h-.75M15 10.5a3 3 0 11-6 0 3 3 0 016 0zm3 0h.008v.008H18V10.5zm-12 0h.008v.008H6V10.5z" />
            </svg>
          </div>
          <div>
            <h3 className="font-semibold">Cashpad — Import ventes</h3>
            <p className="text-sm text-muted">Import CSV pour le moment. API directe bientôt disponible.</p>
          </div>
        </div>
        <p className="text-xs text-muted mt-2">Contactez <a href="mailto:support@cashpad.fr" className="text-accent hover:underline">support@cashpad.fr</a> pour obtenir vos credentials API Cashpad.</p>
      </div>
    </div>
  )
}
