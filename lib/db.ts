import { promises as fs } from 'fs'
import path from 'path'
import { DB, emptyDb } from './types'

/*
 * Storage: the whole second brain is one small JSON document.
 * - Locally (npm run dev) it lives in data/db.json, so there's zero setup.
 * - Deployed (Vercel), set SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY and it lives
 *   in one row of the `app_state` table (see supabase/schema.sql).
 * One person, a few thousand records: a single document is simpler and fast enough.
 */

const SUPA_URL = process.env.SUPABASE_URL
const SUPA_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY
const useSupabase = Boolean(SUPA_URL && SUPA_KEY)
const FILE = process.env.DATA_FILE || path.join(process.cwd(), 'data', 'db.json')

function normalize(raw: Partial<DB> | null | undefined): DB {
  const base = emptyDb()
  if (!raw) return base
  return {
    ...base,
    ...raw,
    settings: { ...base.settings, ...(raw.settings || {}) },
  } as DB
}

async function readFile(): Promise<DB> {
  try {
    return normalize(JSON.parse(await fs.readFile(/*turbopackIgnore: true*/ FILE, 'utf8')))
  } catch (e: unknown) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return emptyDb()
    throw e
  }
}

async function writeFile(db: DB) {
  await fs.mkdir(/*turbopackIgnore: true*/ path.dirname(FILE), { recursive: true })
  const tmp = FILE + '.tmp'
  await fs.writeFile(/*turbopackIgnore: true*/ tmp, JSON.stringify(db, null, 2), 'utf8')
  await fs.rename(/*turbopackIgnore: true*/ tmp, FILE)
}

function supaHeaders() {
  return {
    apikey: SUPA_KEY!,
    Authorization: `Bearer ${SUPA_KEY}`,
    'Content-Type': 'application/json',
  }
}

async function readSupabase(): Promise<DB> {
  const res = await fetch(`${SUPA_URL}/rest/v1/app_state?id=eq.main&select=data`, {
    headers: supaHeaders(),
    cache: 'no-store',
  })
  if (!res.ok) throw new Error(`Supabase read failed: ${res.status} ${await res.text()}`)
  const rows = (await res.json()) as { data: DB }[]
  return normalize(rows[0]?.data)
}

async function writeSupabase(db: DB) {
  const res = await fetch(`${SUPA_URL}/rest/v1/app_state?on_conflict=id`, {
    method: 'POST',
    headers: { ...supaHeaders(), Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({ id: 'main', data: db, updated_at: new Date().toISOString() }),
  })
  if (!res.ok) throw new Error(`Supabase write failed: ${res.status} ${await res.text()}`)
}

export async function loadDb(): Promise<DB> {
  return useSupabase ? readSupabase() : readFile()
}

async function saveDb(db: DB) {
  return useSupabase ? writeSupabase(db) : writeFile(db)
}

// Serialize writes inside this server process so two quick taps don't clobber each other.
let queue: Promise<unknown> = Promise.resolve()

export function mutate<T>(fn: (db: DB) => T | Promise<T>): Promise<T> {
  const run = queue.then(async () => {
    const db = await loadDb()
    const result = await fn(db)
    await saveDb(db)
    return result
  })
  queue = run.catch(() => undefined)
  return run
}

export function newId(prefix = ''): string {
  return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
}

export const storageMode = useSupabase ? 'supabase' : 'local file'
