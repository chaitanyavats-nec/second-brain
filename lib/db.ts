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
    profile: { ...base.profile, ...(raw.profile || {}) },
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

// The version (updated_at) the last read saw, so a write can detect that another
// serverless instance saved in between and retry instead of overwriting it.
type Versioned = { db: DB; version: string | null }

async function readSupabaseVersioned(): Promise<Versioned> {
  const res = await fetch(`${SUPA_URL}/rest/v1/app_state?id=eq.main&select=data,updated_at`, {
    headers: supaHeaders(),
    cache: 'no-store',
  })
  if (!res.ok) throw new Error(`Supabase read failed: ${res.status} ${await res.text()}`)
  const rows = (await res.json()) as { data: DB; updated_at: string }[]
  return { db: normalize(rows[0]?.data), version: rows[0]?.updated_at ?? null }
}

/** Returns false when someone else wrote since `version` was read. */
async function writeSupabase(db: DB, version: string | null): Promise<boolean> {
  const body = JSON.stringify({ id: 'main', data: db, updated_at: new Date().toISOString() })
  if (version === null) {
    // First save ever: insert, but don't clobber a row another instance just created.
    const res = await fetch(`${SUPA_URL}/rest/v1/app_state`, {
      method: 'POST',
      headers: { ...supaHeaders(), Prefer: 'resolution=ignore-duplicates,return=representation' },
      body,
    })
    if (!res.ok) throw new Error(`Supabase write failed: ${res.status} ${await res.text()}`)
    return ((await res.json()) as unknown[]).length > 0
  }
  const res = await fetch(`${SUPA_URL}/rest/v1/app_state?id=eq.main&updated_at=eq.${encodeURIComponent(version)}`, {
    method: 'PATCH',
    headers: { ...supaHeaders(), Prefer: 'return=representation' },
    body,
  })
  if (!res.ok) throw new Error(`Supabase write failed: ${res.status} ${await res.text()}`)
  return ((await res.json()) as unknown[]).length > 0
}

export async function loadDb(): Promise<DB> {
  return useSupabase ? (await readSupabaseVersioned()).db : readFile()
}

// Serialize writes inside this server process so two quick taps don't clobber each other.
let queue: Promise<unknown> = Promise.resolve()

export function mutate<T>(fn: (db: DB) => T | Promise<T>): Promise<T> {
  const run = queue.then(async () => {
    if (!useSupabase) {
      const db = await readFile()
      const result = await fn(db)
      await writeFile(db)
      return result
    }
    // Across serverless instances: read-modify-write with a version check, retried on conflict.
    for (let attempt = 0; attempt < 5; attempt++) {
      const { db, version } = await readSupabaseVersioned()
      const result = await fn(db)
      if (await writeSupabase(db, version)) return result
      await new Promise((r) => setTimeout(r, 60 + Math.random() * 120))
    }
    throw new Error('Could not save: the data kept changing. Try again.')
  })
  queue = run.catch(() => undefined)
  return run
}

export function newId(prefix = ''): string {
  return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
}

export const storageMode = useSupabase ? 'supabase' : 'local file'
