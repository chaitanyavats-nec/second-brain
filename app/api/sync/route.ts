import { NextResponse } from 'next/server'
import { apiAuthorized } from '@/lib/auth'
import { mutate, newId } from '@/lib/db'
import { TZ, addDays, findDate, nowStamp, todayISO } from '@/lib/dates'
import { CalEvent } from '@/lib/types'
import { createPerson, findPersonByName, personMeta } from '@/lib/logic'
import { normalizeMd } from '@/lib/personmd'

export const dynamic = 'force-dynamic'

interface InEvent {
  id?: string
  title?: string
  start?: string
  end?: string
  allDay?: boolean | string
  calendar?: string
}
interface InContact {
  name?: string
  birthday?: string
  phone?: string
}
interface Body {
  events?: InEvent[]
  eventsText?: string
  contacts?: InContact[]
  contactsText?: string
  createPeople?: boolean
  rangeDays?: number
}

/** Convert whatever Shortcuts sends ("2026-12-09T11:00:00+05:30", "9 Dec 2026 at 11:00") into local "YYYY-MM-DDTHH:MM". */
function toLocal(raw: string): { value: string; dateOnly: boolean } | null {
  const s = raw.trim()
  if (!s) return null
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return { value: s, dateOnly: true }
  const t = Date.parse(s.replace(' at ', ' '))
  if (Number.isNaN(t)) {
    const f = findDate(s)
    return f ? { value: f.date, dateOnly: true } : null
  }
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(new Date(t))
  const g = (k: string) => parts.find((p) => p.type === k)?.value || '00'
  const hh = g('hour') === '24' ? '00' : g('hour')
  return { value: `${g('year')}-${g('month')}-${g('day')}T${hh}:${g('minute')}`, dateOnly: false }
}

function parseBirthday(raw?: string): string | undefined {
  if (!raw?.trim()) return undefined
  const s = raw.trim()
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s
  const t = Date.parse(s)
  if (!Number.isNaN(t) && /\d{4}/.test(s)) return new Date(t + 12 * 3600e3).toISOString().slice(0, 10)
  const f = findDate(s)
  return f ? `--${f.date.slice(5)}` : undefined
}

function lines(text?: string): string[][] {
  return (text || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => l.split('|').map((x) => x.trim()))
}

/**
 * POST /api/sync — called by a daily Shortcuts automation.
 * Calendar events replace what's stored for the synced window; contacts fill in birthdays and phones.
 * See docs/SHORTCUTS.md for the exact shortcut.
 */
export async function POST(req: Request) {
  if (!(await apiAuthorized(req))) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const body = (await req.json().catch(() => ({}))) as Body
  const today = todayISO()
  const range = Math.max(1, Math.min(60, Number(body.rangeDays) || 14))

  const events: InEvent[] = [
    ...(body.events || []),
    ...lines(body.eventsText).map(([title, start, end, calendar, allDay]) => ({ title, start, end, calendar, allDay })),
  ]
  const contacts: InContact[] = [
    ...(body.contacts || []),
    ...lines(body.contactsText).map(([name, birthday, phone]) => ({ name, birthday, phone })),
  ]

  const result = await mutate((db) => {
    let cal = 0
    if (events.length || body.eventsText !== undefined || body.events !== undefined) {
      const from = addDays(today, -1)
      const to = addDays(today, range)
      const incoming: CalEvent[] = []
      for (const e of events) {
        if (!e.title || !e.start) continue
        const st = toLocal(e.start)
        if (!st) continue
        const en = e.end ? toLocal(e.end) : null
        const allDay = st.dateOnly || e.allDay === true || String(e.allDay).toLowerCase() === 'yes' || String(e.allDay).toLowerCase() === 'true'
        incoming.push({
          id: e.id || `${e.title}|${st.value}`,
          title: e.title,
          start: allDay ? st.value.slice(0, 10) : st.value,
          end: en?.value,
          allDay,
          calendar: e.calendar || undefined,
        })
      }
      // Replace the synced window; keep older history and anything outside it
      db.calEvents = db.calEvents.filter((c) => c.start.slice(0, 10) < from || c.start.slice(0, 10) > to)
      db.calEvents.push(...incoming)
      db.calEvents = db.calEvents.filter((c) => c.start.slice(0, 10) >= addDays(today, -90))
      cal = incoming.length
    }

    let updated = 0
    let created = 0
    for (const c of contacts) {
      if (!c.name) continue
      let p = findPersonByName(db, c.name)
      const birthday = parseBirthday(c.birthday)
      if (!p) {
        if (!body.createPeople) continue
        p = createPerson(db, c.name, today)
        created++
      } else updated++
      if (birthday && !p.birthday) {
        p.birthday = birthday
        p.notesMd = normalizeMd(p.notesMd, personMeta(p), today)
        if (!db.events.some((e) => e.personId === p!.id && /birthday/i.test(e.title))) {
          db.events.push({
            id: newId('e_'),
            personId: p.id,
            title: `${p.name}'s birthday`,
            date: birthday.startsWith('--') ? `2000-${birthday.slice(2)}` : birthday,
            yearly: true,
            leadDays: 7,
            createdAt: nowStamp(),
          })
        }
      }
      if (c.phone && !p.phone) p.phone = c.phone
    }
    db.settings.lastSync = nowStamp()
    return { calendarEvents: cal, peopleUpdated: updated, peopleCreated: created }
  })

  return NextResponse.json({
    ok: true,
    ...result,
    summary: `Synced ${result.calendarEvents} events, updated ${result.peopleUpdated} people${result.peopleCreated ? `, added ${result.peopleCreated}` : ''}.`,
  })
}
