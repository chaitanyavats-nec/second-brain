import { NextResponse } from 'next/server'
import { apiAuthorized } from '@/lib/auth'
import { loadDb, mutate, newId } from '@/lib/db'
import { nowStamp } from '@/lib/dates'
import { parseCapture } from '@/lib/ai'
import { applyItems, describeItem } from '@/lib/logic'

export const dynamic = 'force-dynamic'

async function readText(req: Request): Promise<string> {
  const type = req.headers.get('content-type') || ''
  if (type.includes('application/json')) {
    const body = (await req.json().catch(() => ({}))) as { text?: string }
    return String(body.text || '')
  }
  if (type.includes('form')) {
    const form = await req.formData()
    return String(form.get('text') || '')
  }
  return await req.text()
}

/**
 * POST /api/capture  — used by the Back Tap shortcut.
 * Body: {"text": "..."} (JSON), a form field "text", or plain text.
 * Default: sorted items wait in the Home inbox for you to confirm.
 * Add ?auto=1 to file them straight away.
 */
export async function POST(req: Request) {
  if (!(await apiAuthorized(req))) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const text = (await readText(req)).trim()
  if (!text) return NextResponse.json({ error: 'No text sent' }, { status: 400 })
  const auto = new URL(req.url).searchParams.get('auto') === '1'

  const db = await loadDb()
  const { items, by } = await parseCapture(text, db.people)
  await mutate((d) => {
    if (auto) applyItems(d, items)
    d.captures.unshift({
      id: newId('c_'),
      text,
      source: 'shortcut',
      status: auto ? 'filed' : 'inbox',
      parsed: items,
      createdAt: nowStamp(),
    })
    d.captures = d.captures.slice(0, 300)
  })
  const lines = items.map(describeItem)
  return NextResponse.json({
    ok: true,
    by,
    filed: auto,
    summary: items.length ? `${auto ? 'Saved' : 'In your inbox'}: ${lines.join('; ')}` : 'Saved to your inbox',
    items: lines,
  })
}
