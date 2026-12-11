import { NextResponse } from 'next/server'
import { apiAuthorized } from '@/lib/auth'
import { loadDb } from '@/lib/db'

export const dynamic = 'force-dynamic'

/** GET /api/people/:id/md — download a person's markdown file. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await apiAuthorized(req))) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const db = await loadDb()
  const p = db.people.find((x) => x.id === id)
  if (!p) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  const file = p.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'person'
  return new NextResponse(p.notesMd, {
    headers: {
      'Content-Type': 'text/markdown; charset=utf-8',
      'Content-Disposition': `attachment; filename="${file}.md"`,
    },
  })
}
