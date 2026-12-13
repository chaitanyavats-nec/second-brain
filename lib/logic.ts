import { DB, Habit, ParsedItem, Person, PersonEvent, Task } from './types'
import { addDays, daysBetween, nextOccurrence, nowHourMinute, nowStamp, startOfWeek, todayISO, weekday } from './dates'
import { addNote, initMd } from './personmd'
import { newId } from './db'

// ---------------- people ----------------

export function findPersonByName(db: DB, name: string): Person | undefined {
  const n = name.trim().toLowerCase()
  return (
    db.people.find((p) => p.name.toLowerCase() === n) ||
    db.people.find((p) => p.aliases.some((a) => a.toLowerCase() === n)) ||
    db.people.find((p) => p.name.toLowerCase().split(' ')[0] === n)
  )
}

export function createPerson(db: DB, name: string, today = todayISO()): Person {
  const p: Person = {
    id: newId('p_'),
    name: name.trim(),
    aliases: [],
    notesMd: initMd({ name: name.trim() }, today),
    noteVersions: [],
    createdAt: nowStamp(),
  }
  db.people.push(p)
  return p
}

export function ensurePerson(db: DB, name: string, today = todayISO()): Person {
  return findPersonByName(db, name) || createPerson(db, name, today)
}

export function saveVersion(p: Person) {
  p.noteVersions.unshift({ at: nowStamp(), md: p.notesMd })
  p.noteVersions = p.noteVersions.slice(0, 20)
}

export function personMeta(p: Person) {
  return { name: p.name, aliases: p.aliases, birthday: p.birthday }
}

export function addPersonNote(db: DB, person: Person, section: string, text: string, today = todayISO()) {
  saveVersion(person)
  const r = addNote(person.notesMd, personMeta(person), section, text, today)
  person.notesMd = r.md
  return r.result
}

export function daysSinceTalked(p: Person, today = todayISO()): number | null {
  return p.lastTalked ? daysBetween(p.lastTalked, today) : null
}

// ---------------- applying quick-add items ----------------

export function describeItem(i: ParsedItem): string {
  switch (i.kind) {
    case 'task':
      return `Task: ${i.title}${i.due ? ` (due ${i.due})` : ''}${i.planned ? ` (on ${i.planned})` : ''}${i.waitingOn ? ` (waiting on ${i.waitingOn})` : ''}`
    case 'person_note':
      return `${i.personName} → ${i.section.replace('/', ': ')}: ${i.text}`
    case 'event':
      return `Event: ${i.title} on ${i.date}${i.giftIdea ? `, gift: ${i.giftIdea}` : ''}`
    case 'habit':
      return `Habit: ${i.name}`
    case 'talked':
      return `Talked to ${i.personName} today`
    case 'owe_update':
      return `Owe ${i.personName} an update: ${i.text}`
    case 'contact_goal':
      return `Reach out to ${i.personName} every ${i.days} days`
    case 'idea':
      return `Idea: ${i.text}`
  }
}

export function applyItems(db: DB, items: ParsedItem[], today = todayISO()): string[] {
  const done: string[] = []
  for (const i of items) {
    switch (i.kind) {
      case 'task': {
        db.tasks.push({
          id: newId('t_'),
          title: i.title,
          area: i.area,
          status: i.waitingOn ? 'waiting' : 'todo',
          due: i.due,
          planned: i.planned,
          waitingOn: i.waitingOn,
          waitingSince: i.waitingOn ? today : undefined,
          createdAt: nowStamp(),
        })
        break
      }
      case 'person_note': {
        const p = ensurePerson(db, i.personName, today)
        addPersonNote(db, p, i.section, i.text, today)
        break
      }
      case 'event': {
        const p = i.personName ? ensurePerson(db, i.personName, today) : undefined
        const tpl = templateFor(i.title)
        const evId = newId('e_')
        db.events.push({
          id: evId,
          steps: p && tpl !== 'other' ? STEP_TEMPLATES[tpl].map((st) => ({ ...st, id: newId('st_') })) : undefined,
          personId: p?.id,
          title: i.title,
          date: i.date,
          yearly: i.yearly,
          leadDays: i.leadDays,
          gift: i.giftIdea ? { idea: i.giftIdea, stage: 'idea' } : undefined,
          createdAt: nowStamp(),
        })
        syncEventSteps(db, today, evId)
        if (p && /birthday/i.test(i.title) && !p.birthday) p.birthday = `--${i.date.slice(5)}`
        if (p && i.giftIdea) addPersonNote(db, p, 'Wishlist', i.giftIdea, today)
        break
      }
      case 'habit':
        db.habits.push({ id: newId('h_'), name: i.name, icon: 'circle-check', target: i.target, createdAt: nowStamp() })
        break
      case 'talked': {
        const p = ensurePerson(db, i.personName, today)
        p.lastTalked = today
        break
      }
      case 'owe_update': {
        const p = ensurePerson(db, i.personName, today)
        p.oweUpdate = { text: i.text, since: today }
        break
      }
      case 'contact_goal': {
        const p = ensurePerson(db, i.personName, today)
        p.contactGoalDays = i.days
        break
      }
      case 'idea':
        db.ideas.unshift({ id: newId('i_'), kind: 'idea', text: i.text, createdAt: nowStamp() })
        break
    }
    done.push(describeItem(i))
  }
  return done
}

// ---------------- habits ----------------

export function habitDueOn(h: Habit, date: string): boolean {
  if (h.target.kind === 'days') return h.target.days.length === 0 || h.target.days.includes(weekday(date))
  return true
}

/** done only once the day's goal is reached; a partly counted day is null. */
export function logStatus(db: DB, habitId: string, date: string): 'done' | 'skip' | null {
  const l = db.habitLogs.find((x) => x.habitId === habitId && x.date === date)
  if (!l) return null
  if (l.status === 'skip') return 'skip'
  if (l.count === undefined) return 'done'
  const h = db.habits.find((x) => x.id === habitId)
  return l.count >= Math.max(1, h?.goal || 1) ? 'done' : null
}

/** How far into today's goal (e.g. 3 of 8 glasses). */
export function habitCount(db: DB, h: Habit, date: string): number {
  const l = db.habitLogs.find((x) => x.habitId === h.id && x.date === date)
  if (!l || l.status === 'skip') return 0
  return l.count ?? (l.status === 'done' ? habitGoal(h) : 0)
}

export const habitGoal = (h: Habit) => Math.max(1, h.goal || 1)

/** Plain label for the schedule. */
export function scheduleLabel(h: Habit): string {
  const t = h.target
  if (t.kind === 'daily') return 'Every day'
  if (t.kind === 'weekly') return t.times >= 7 ? 'Every day' : `${t.times}× a week, any days`
  const d = [...t.days].sort()
  if (d.length === 7) return 'Every day'
  if (d.join() === '1,2,3,4,5') return 'Weekdays'
  if (d.join() === '0,6') return 'Weekends'
  return d.map((x) => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][x]).join(' ')
}

export function weekDoneCount(db: DB, h: Habit, date: string): number {
  const start = startOfWeek(date)
  const end = addDays(start, 6)
  return db.habitLogs.filter((l) => l.habitId === h.id && l.date >= start && l.date <= end && logStatus(db, h.id, l.date) === 'done').length
}

/** Is this habit something to do today? Weekly targets stop showing once met. */
export function habitActiveToday(db: DB, h: Habit, today: string): boolean {
  if (h.archived) return false
  if (h.target.kind === 'weekly') return weekDoneCount(db, h, today) < h.target.times || logStatus(db, h.id, today) === 'done'
  return habitDueOn(h, today)
}

/** "Never miss twice" streak: single misses are forgiven, two in a row end it. */
export function habitStreak(db: DB, h: Habit, today: string): { streak: number; atRisk: boolean } {
  if (h.target.kind === 'weekly') {
    // Count consecutive weeks hitting the target (current week counts if already met)
    let weeks = 0
    let wk = startOfWeek(today)
    if (weekDoneCount(db, h, wk) >= h.target.times) weeks++
    wk = addDays(wk, -7)
    while (weekDoneCount(db, h, wk) >= h.target.times && weeks < 520) {
      weeks++
      wk = addDays(wk, -7)
    }
    return { streak: weeks, atRisk: false }
  }
  let streak = 0
  let misses = 0
  let d = today
  const created = h.createdAt.slice(0, 10)
  const todayDone = logStatus(db, h.id, today) === 'done'
  if (!todayDone) d = addDays(today, -1) // today isn't over yet
  let lastWasMiss = false
  let atRisk = false
  for (let i = 0; i < 400 && d >= created; i++, d = addDays(d, -1)) {
    if (!habitDueOn(h, d)) continue
    const s = logStatus(db, h.id, d)
    if (s === 'done' || s === 'skip') {
      if (s === 'done') streak++
      lastWasMiss = false
    } else {
      if (lastWasMiss) break
      if (streak === 0 && misses === 0) atRisk = !todayDone && habitDueOn(h, today)
      misses++
      lastWasMiss = true
    }
  }
  return { streak, atRisk }
}

// ---------------- events & gifts ----------------

export interface UpcomingEvent {
  event: PersonEvent
  person?: Person
  on: string
  orderBy: string
  daysTo: number
  daysToOrder: number
}

export function upcomingEvents(db: DB, today: string, withinDays = 45): UpcomingEvent[] {
  return db.events
    .map((e) => {
      const on = nextOccurrence(e.date, e.yearly, today)
      return {
        event: e,
        person: db.people.find((p) => p.id === e.personId),
        on,
        orderBy: addDays(on, -e.leadDays),
        daysTo: daysBetween(today, on),
        daysToOrder: daysBetween(today, addDays(on, -e.leadDays)),
      }
    })
    .filter((u) => u.daysTo >= 0 && u.daysTo <= withinDays)
    .sort((a, b) => a.daysTo - b.daysTo)
}

/** Gifts still to order whose order-by date is within two weeks (or overdue). */
export function giftsToOrder(db: DB, today: string): UpcomingEvent[] {
  return upcomingEvents(db, today, 60).filter(
    (u) => (!u.event.gift || u.event.gift.stage === 'idea') && u.daysToOrder <= 14,
  )
}

// ---------------- tasks ----------------

export function openTasks(db: DB): Task[] {
  return db.tasks.filter((t) => t.status !== 'done')
}

export function topThree(db: DB, today: string): { top: Task[]; moreToday: number } {
  const score = (t: Task) => {
    if (t.pinned) return 0
    if (t.due && t.due < today) return 1
    if (t.due === today) return 2
    if (t.planned && t.planned <= today) return 3
    if (t.due && daysBetween(today, t.due) <= 2) return 4
    return 9
  }
  const candidates = openTasks(db)
    .filter((t) => t.status === 'todo' && score(t) < 9)
    .sort((a, b) => score(a) - score(b) || (a.time || '99').localeCompare(b.time || '99'))
  return { top: candidates.slice(0, 3), moreToday: Math.max(0, candidates.length - 3) }
}

// ---------------- agenda ----------------

export type AgendaItem =
  | { type: 'cal'; time: string; title: string; id: string; calendar?: string }
  | { type: 'task'; time: string; task: Task; overdue: boolean }
  | { type: 'event'; time: string; title: string; personId?: string; id: string }
  | { type: 'order'; time: string; title: string; personId?: string; id: string }

export function agendaFor(db: DB, date: string, today: string): AgendaItem[] {
  const items: AgendaItem[] = []
  for (const c of db.calEvents) {
    if (c.start.slice(0, 10) !== date) continue
    items.push({ type: 'cal', time: c.allDay ? '' : c.start.slice(11, 16), title: c.title, id: c.id, calendar: c.calendar })
  }
  for (const t of db.tasks) {
    if (t.status === 'done' && t.doneAt?.slice(0, 10) !== date) continue
    const when = t.planned || t.due
    const overdue = date === today && t.status !== 'done' && Boolean(when && when < today)
    if (when === date || overdue) items.push({ type: 'task', time: t.time || '', task: t, overdue })
  }
  for (const u of upcomingEvents(db, date, 0)) {
    items.push({ type: 'event', time: '', title: u.event.title, personId: u.person?.id, id: u.event.id })
  }
  for (const e of db.events) {
    const on = nextOccurrence(e.date, e.yearly, date)
    const orderBy = addDays(on, -e.leadDays)
    if (orderBy === date && e.gift && e.gift.stage === 'idea')
      items.push({ type: 'order', time: '', title: `Order ${e.gift.idea} (${e.title})`, personId: e.personId, id: e.id })
  }
  return items.sort((a, b) => (a.time || '24').localeCompare(b.time || '24'))
}

export function dayLoad(db: DB, date: string, today: string): number {
  return agendaFor(db, date, today).length
}

// ---------------- widget / API summary ----------------

export function todaySummary(db: DB, today = todayISO()) {
  const { top, moreToday } = topThree(db, today)
  const habits = db.habits.filter((h) => habitActiveToday(db, h, today))
  const habitsDone = habits.filter((h) => logStatus(db, h.id, today) === 'done').length
  return {
    date: today,
    top3: top.map((t) => ({ title: t.title, due: t.due, area: t.area })),
    moreToday,
    habits: { done: habitsDone, total: habits.length, items: habits.map((h) => ({ name: h.name, done: logStatus(db, h.id, today) === 'done' })) },
    orderBy: giftsToOrder(db, today).map((u) => ({
      title: u.event.title,
      gift: u.event.gift?.idea,
      orderBy: u.orderBy,
      daysToOrder: u.daysToOrder,
    })),
    owe: db.people
      .filter((p) => p.oweUpdate)
      .map((p) => ({ name: p.name, text: p.oweUpdate!.text, days: daysBetween(p.oweUpdate!.since, today) })),
    inbox: db.captures.filter((c) => c.status === 'inbox').length,
    nextEvent: agendaFor(db, today, today).find((a) => a.type === 'cal' && a.time >= nowHourMinute()) || null,
    widget: widgetData(db, today),
  }
}

/** Everything the iOS widget draws, already worked out so the script stays dumb. */
export function widgetData(db: DB, today = todayISO()) {
  const now = nowHourMinute()
  const { top, moreToday } = topThree(db, today)
  const open = db.tasks.filter((t) => t.status !== 'done')
  const dueToday = open.filter((t) => (t.planned && t.planned <= today) || (t.due && t.due <= today))
  const doneToday = db.tasks.filter((t) => t.doneAt?.slice(0, 10) === today)
  const habits = db.habits.filter((h) => habitActiveToday(db, h, today))
  const group = (t: Task) => db.projects.find((p) => p.id === (t.projectIds?.[0] || t.projectId))?.name
  const label = (t: Task) => {
    const d = t.due || t.planned
    if (!d) return ''
    if (d < today) return 'late'
    if (d === today) return t.due ? 'due today' : 'today'
    const n = daysBetween(today, d)
    return n === 1 ? 'tomorrow' : `${n}d`
  }
  const timed = [
    ...db.calEvents.filter((c) => !c.allDay && c.start.slice(0, 10) === today).map((c) => ({ time: c.start.slice(11, 16), title: c.title, kind: 'event' })),
    ...open.filter((t) => t.planned === today && t.time).map((t) => ({ time: t.time!, title: t.title, kind: 'task' })),
  ]
    .filter((x) => x.time >= now)
    .sort((a, b) => a.time.localeCompare(b.time))
  const gift = giftsToOrder(db, today)[0]
  const trip = db.projects
    .filter((p) => p.kind === 'trip' && !p.archived && p.startDate && (p.endDate || p.startDate) >= today)
    .sort((a, b) => a.startDate!.localeCompare(b.startDate!))[0]
  const mood = db.moods.filter((m) => m.date === today).sort((a, b) => b.time.localeCompare(a.time))[0]
  const h = Number(now.slice(0, 2))
  return {
    greeting: (h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening') + (db.profile.name ? `, ${db.profile.name.split(' ')[0]}` : ''),
    date: today,
    tasks: {
      done: doneToday.length,
      total: dueToday.length + doneToday.length,
      top: top.map((t) => ({ id: t.id, title: t.title, label: label(t), group: group(t) || '', late: Boolean((t.due || t.planned || '9') < today) })),
      more: moreToday,
    },
    habits: {
      done: habits.filter((x) => logStatus(db, x.id, today) === 'done').length,
      total: habits.length,
      items: habits.slice(0, 8).map((x) => ({ name: x.name, icon: x.icon, done: logStatus(db, x.id, today) === 'done', count: habitCount(db, x, today), goal: habitGoal(x) })),
    },
    next: timed[0] || null,
    gift: gift ? { title: gift.event.gift?.idea || 'Pick a gift', for: gift.event.title, late: gift.daysToOrder < 0, personId: gift.person?.id || '' } : null,
    trip: trip
      ? { id: trip.id, name: trip.name, inDays: Math.max(0, daysBetween(today, trip.startDate!)), toSort: (trip.checklist || []).filter((c) => !c.done).length }
      : null,
    mood: mood ? { mood: mood.mood, time: mood.time } : null,
  }
}

export function reachOut(db: DB, today: string): { person: Person; days: number; goal: number }[] {
  return db.people
    .filter((p) => p.contactGoalDays)
    .map((p) => ({ person: p, days: p.lastTalked ? daysBetween(p.lastTalked, today) : 999, goal: p.contactGoalDays! }))
    .filter((x) => x.days >= x.goal)
    .sort((a, b) => b.days - b.goal - (a.days - a.goal))
}

// ---------------- event steps → tasks ----------------

export const STEP_TEMPLATES: Record<string, { title: string; daysBefore: number; time?: string }[]> = {
  birthday: [
    { title: 'Decide the gift', daysBefore: 14 },
    { title: 'Plan the wish or call', daysBefore: 1 },
    { title: 'Wish them', daysBefore: 0, time: '09:00' },
  ],
  anniversary: [
    { title: 'Book dinner', daysBefore: 10 },
    { title: 'Wish them', daysBefore: 0, time: '09:00' },
  ],
  other: [{ title: 'Get ready', daysBefore: 1, time: '19:00' }],
}

export function templateFor(title: string): string {
  if (/birthday|bday/i.test(title)) return 'birthday'
  if (/anniversary/i.test(title)) return 'anniversary'
  return 'other'
}

/**
 * Turns each event's steps into real tasks for its next occurrence, so they show in
 * agenda and lists and can carry reminders. One task per step per occurrence (stepKey).
 * Yearly events roll over once the day has passed. Open tasks for steps that were
 * removed or changed are rebuilt; finished ones are left alone.
 */
export function syncEventSteps(db: DB, today = todayISO(), onlyEventId?: string) {
  for (const e of db.events) {
    if (onlyEventId && e.id !== onlyEventId) continue
    const occ = nextOccurrence(e.date, e.yearly, today)
    if (!e.yearly && occ < today) continue
    if (daysBetween(today, occ) > 120) continue // make them when they're near
    const steps = e.steps || []
    const person = db.people.find((p) => p.id === e.personId)
    const wanted = new Map(steps.map((st) => [`${e.id}:${st.id}:${occ}`, st]))
    // drop open tasks for this occurrence whose step is gone or changed
    db.tasks = db.tasks.filter((t) => {
      if (t.eventId !== e.id || t.status === 'done' || !t.stepKey?.endsWith(`:${occ}`)) return true
      const st = wanted.get(t.stepKey)
      if (!st) return false
      const planned = addDays(occ, -st.daysBefore)
      return t.planned === planned && (t.time || '') === (st.time || '') && t.title === stepTitle(st.title, e, person)
    })
    for (const [key, st] of wanted) {
      if (db.tasks.some((t) => t.stepKey === key)) continue
      db.tasks.push({
        id: newId('t_'),
        title: stepTitle(st.title, e, person),
        area: 'personal',
        status: 'todo',
        planned: addDays(occ, -st.daysBefore),
        time: st.time || undefined,
        reminder: st.time ? true : undefined,
        personId: e.personId,
        eventId: e.id,
        stepKey: key,
        createdAt: nowStamp(),
      })
    }
  }
}

function stepTitle(step: string, e: PersonEvent, person?: Person) {
  const who = person ? person.name.split(' ')[0] : ''
  const what = who && /birthday|anniversary/i.test(e.title) ? `${who}'s ${e.title.replace(/^.*?'s\s+/i, '').toLowerCase()}` : e.title
  return `${step} · ${what}`
}
