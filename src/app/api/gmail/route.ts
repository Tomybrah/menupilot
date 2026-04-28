import { NextRequest, NextResponse } from 'next/server'
import { google } from 'googleapis'
import { createClient } from '@supabase/supabase-js'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
)

// GET: Generate OAuth URL
export async function GET() {
  const clientId = process.env.GOOGLE_CLIENT_ID
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET
  const redirectUri = process.env.GOOGLE_REDIRECT_URI

  if (!clientId || !clientSecret || !redirectUri) {
    return NextResponse.json({
      configured: false,
      error: 'Variables GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET et GOOGLE_REDIRECT_URI non configurées',
    })
  }

  const oauth2Client = new google.auth.OAuth2(clientId, clientSecret, redirectUri)
  const authUrl = oauth2Client.generateAuthUrl({
    access_type: 'offline',
    scope: ['https://www.googleapis.com/auth/gmail.readonly'],
    prompt: 'consent',
  })

  return NextResponse.json({ configured: true, authUrl })
}

// POST: Scan Gmail for invoices
export async function POST(req: NextRequest) {
  const { tokens, days = 30 } = await req.json()

  if (!tokens?.access_token) {
    return NextResponse.json({ error: 'Non connecté à Gmail' }, { status: 401 })
  }

  const clientId = process.env.GOOGLE_CLIENT_ID
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET
  const redirectUri = process.env.GOOGLE_REDIRECT_URI

  if (!clientId || !clientSecret) {
    return NextResponse.json({ error: 'Google OAuth non configuré' }, { status: 500 })
  }

  const oauth2Client = new google.auth.OAuth2(clientId, clientSecret, redirectUri)
  oauth2Client.setCredentials(tokens)

  const gmail = google.gmail({ version: 'v1', auth: oauth2Client })

  try {
    // Get suppliers from DB
    const { data: fournisseurs } = await supabase.from('fournisseurs').select('nom')
    const supplierNames = (fournisseurs ?? []).map(f => f.nom.toLowerCase())

    // Build search query: invoices with PDF attachments from the last N days
    const keywords = ['facture', 'invoice', 'bon de livraison', 'receipt', ...supplierNames]
    const keywordQuery = keywords.map(k => `"${k}"`).join(' OR ')
    const query = `(${keywordQuery}) has:attachment filename:pdf newer_than:${days}d`

    const { data } = await gmail.users.messages.list({
      userId: 'me',
      q: query,
      maxResults: 50,
    })

    const messages = data.messages ?? []
    const results: { id: string; from: string; subject: string; date: string; snippet: string; attachments: { id: string; filename: string; mimeType: string }[] }[] = []

    for (const msg of messages) {
      const { data: detail } = await gmail.users.messages.get({
        userId: 'me',
        id: msg.id!,
        format: 'full',
      })

      const headers = detail.payload?.headers ?? []
      const from = headers.find(h => h.name === 'From')?.value ?? ''
      const subject = headers.find(h => h.name === 'Subject')?.value ?? ''
      const date = headers.find(h => h.name === 'Date')?.value ?? ''

      // Collect PDF attachments
      const attachments: { id: string; filename: string; mimeType: string }[] = []
      function collectAttachments(parts: unknown[]): void {
        for (const p of parts as { filename?: string; mimeType?: string; body?: { attachmentId?: string }; parts?: unknown[] }[]) {
          if (p.filename && p.filename.toLowerCase().endsWith('.pdf') && p.body?.attachmentId) {
            attachments.push({
              id: p.body.attachmentId,
              filename: p.filename,
              mimeType: p.mimeType ?? 'application/pdf',
            })
          }
          if (p.parts) collectAttachments(p.parts)
        }
      }

      if (detail.payload?.parts) collectAttachments(detail.payload.parts)

      if (attachments.length === 0) continue

      results.push({
        id: msg.id!,
        from,
        subject,
        date: date ? new Date(date).toISOString() : '',
        snippet: detail.snippet ?? '',
        attachments,
      })
    }

    return NextResponse.json({ success: true, emails: results, total: messages.length })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error'
    return NextResponse.json({ error: `Erreur Gmail: ${message}` }, { status: 500 })
  }
}
