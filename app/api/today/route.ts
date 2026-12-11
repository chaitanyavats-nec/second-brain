import { NextResponse } from 'next/server'
import { apiAuthorized } from '@/lib/auth'
import { loadDb } from '@/lib/db'
import { todaySummary } from '@/lib/logic'

export const dynamic = 'force-dynamic'

/** GET /api/today — compact summary for the Scriptable widget. */
export async function GET(req: Request) {
  if (!(await apiAuthorized(req))) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  return NextResponse.json(todaySummary(await loadDb()))
}
