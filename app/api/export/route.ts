import { NextResponse } from 'next/server'
import { apiAuthorized } from '@/lib/auth'
import { loadDb } from '@/lib/db'
import { todayISO } from '@/lib/dates'

export const dynamic = 'force-dynamic'

/** GET /api/export — everything as one JSON file (people's markdown included). */
export async function GET(req: Request) {
  if (!(await apiAuthorized(req))) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const db = await loadDb()
  const { pushSubs: _omit, ...rest } = db
  return new NextResponse(JSON.stringify(rest, null, 2), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="second-brain-${todayISO()}.json"`,
    },
  })
}
