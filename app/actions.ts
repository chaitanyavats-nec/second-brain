'use server'

import { revalidatePath } from 'next/cache'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { loadDb, mutate, newId } from '@/lib/db'
import { todayISO, nowStamp, nowHourMinute } from '@/lib/dates'
import { HOME_SECTIONS } from '@/lib/home'
import { GiftStage, HabitTarget, ParsedItem, PushSub, Task, taskGroupIds } from '@/lib/types'
import { groupOptions, personOptions } from '@/lib/options'
import { aiEnabled, askBrain, parseCapture, suggestGifts } from '@/lib/ai'
import { classifyNote, splitClauses, splitLines } from '@/lib/parse'
import { markGifted, normalizeMd, sectionBullets, unboughtWishes, giftsGiven } from '@/lib/personmd'
import { addPersonNote, applyItems, createPerson, findPersonByName, personMeta, saveVersion, STEP_TEMPLATES, syncEventSteps } from '@/lib/logic'
import { COOKIE, sessionToken } from '@/lib/auth'
import { sendPush } from '@/lib/push'
import { loadDemo as fillDemo } from '@/lib/demo'

const s = (f: FormData, k: string) => String(f.get(k) ?? '').trim()
const refresh = () => revalidatePath('/', 'layout')
// Forms from the quick-add sheet send `back` so the user lands where the item lives.
const goBack = (f: FormData) => {
  const back = s(f, 'back')
  if (back.startsWith('/') && !back.startsWith('//')) redirect(back)
}

function cleanUrl(v: string): string | undefined {
  const t = v.trim()
  if (!t) return undefined
  return /^[a-z][a-z0-9+.-]*:/i.test(t) ? t : `https://${t}`
}

function parseLinks(f: FormData): string[] | undefined {
  const raw = [s(f, 'links'), s(f, 'link')].join('\n')
  const out = [...new Set(raw.split(/[\n,\s]+/).map((x) => cleanUrl(x.replace(/^[•\-*]+/, ''))).filter(Boolean) as string[])]
  return out.length ? out : undefined
}

function parseGroups(f: FormData): string[] {
  return [...new Set([...f.getAll('projectIds'), f.get('projectId')].map((v) => String(v ?? '').trim()).filter(Boolean))]
}

function normalizeBirthday(v: string): string | undefined {
  const t = v.trim()
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t
  const m = t.match(/^(?:--)?(\d{2})-(\d{2})$/)
  if (m) return `--${m[1]}-${m[2]}`
  return undefined
}

// ---------------- auth ----------------

export async function login(_: unknown, form: FormData): Promise<{ error?: string }> {
  if (s(form, 'password') !== (process.env.APP_PASSWORD || '')) return { error: 'Wrong password. Try again.' }
  const jar = await cookies()
  jar.set(COOKIE, await sessionToken(), {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 365,
  })
  redirect('/')
}

// ---------------- quick add ----------------

export async function previewCapture(text: string): Promise<{ items: ParsedItem[]; by: 'ai' | 'rules' }> {
  const db = await loadDb()
  return parseCapture(text, db.people)
}

export async function saveItems(items: ParsedItem[], captureId?: string, rawText?: string): Promise<string[]> {
  const done = await mutate((db) => {
    const out = applyItems(db, items)
    if (captureId) {
      const c = db.captures.find((x) => x.id === captureId)
      if (c) c.status = 'filed'
    } else if (rawText) {
      db.captures.unshift({ id: newId('c_'), text: rawText, source: 'app', status: 'filed', parsed: items, createdAt: nowStamp() })
      db.captures = db.captures.slice(0, 300)
    }
    return out
  })
  refresh()
  return done
}

export async function dismissCapture(id: string) {
  await mutate((db) => {
    const c = db.captures.find((x) => x.id === id)
    if (c) c.status = 'dismissed'
  })
  refresh()
}

// ---------------- tasks ----------------

export async function addTask(form: FormData) {
  const title = s(form, 'title')
  if (!title) return
  await mutate((db) => {
    db.tasks.push({
      id: newId('t_'),
      title,
      area: s(form, 'area') === 'work' ? 'work' : 'personal',
      status: s(form, 'waitingOn') ? 'waiting' : 'todo',
      due: s(form, 'due') || undefined,
      planned: s(form, 'planned') || undefined,
      time: s(form, 'time') || undefined,
      waitingOn: s(form, 'waitingOn') || undefined,
      waitingSince: s(form, 'waitingOn') ? todayISO() : undefined,
      projectIds: parseGroups(form).length ? parseGroups(form) : undefined,
      projectId: parseGroups(form)[0],
      personId: s(form, 'personId') || undefined,
      notes: s(form, 'notes') || undefined,
      links: parseLinks(form),
      reminder: s(form, 'reminder') ? true : undefined,
      createdAt: nowStamp(),
    })
  })
  refresh()
  goBack(form)
}

export async function toggleTask(form: FormData) {
  const id = s(form, 'id')
  await mutate((db) => {
    const t = db.tasks.find((x) => x.id === id)
    if (!t) return
    if (t.status === 'done') {
      t.status = t.waitingOn ? 'waiting' : 'todo'
      t.doneAt = undefined
    } else {
      t.status = 'done'
      t.doneAt = nowStamp()
      t.pinned = false
    }
  })
  refresh()
}

export async function pinTask(form: FormData) {
  const id = s(form, 'id')
  await mutate((db) => {
    const t = db.tasks.find((x) => x.id === id)
    if (t) t.pinned = !t.pinned
  })
  refresh()
}

export async function planTask(form: FormData) {
  const id = s(form, 'id')
  const date = s(form, 'date') || todayISO()
  await mutate((db) => {
    const t = db.tasks.find((x) => x.id === id)
    if (t) t.planned = date
  })
  refresh()
}

export async function updateTask(form: FormData) {
  const id = s(form, 'id')
  await mutate((db) => {
    const t = db.tasks.find((x) => x.id === id)
    if (!t) return
    t.title = s(form, 'title') || t.title
    t.area = s(form, 'area') === 'work' ? 'work' : 'personal'
    t.due = s(form, 'due') || undefined
    t.planned = s(form, 'planned') || undefined
    t.time = s(form, 'time') || undefined
    if (form.has('projectIds') || form.has('projectId') || form.has('groupsField')) {
      const g = parseGroups(form)
      t.projectIds = g.length ? g : undefined
      t.projectId = g[0]
    }
    t.notes = s(form, 'notes') || undefined
    if (form.has('personId')) t.personId = s(form, 'personId') || undefined
    if (form.has('reminderField')) t.reminder = form.get('reminder') === 'on' ? true : undefined
    if (form.has('pinnedField')) t.pinned = form.get('pinned') === 'on' ? true : undefined
    t.links = parseLinks(form)
    t.link = undefined
    const w = s(form, 'waitingOn')
    if (w && !t.waitingOn) t.waitingSince = todayISO()
    t.waitingOn = w || undefined
    if (t.status !== 'done') t.status = w ? 'waiting' : 'todo'
  })
  refresh()
}

export async function deleteTask(form: FormData) {
  const id = s(form, 'id')
  await mutate((db) => {
    db.tasks = db.tasks.filter((x) => x.id !== id)
  })
  refresh()
}

// ---------------- projects ----------------

export async function saveProject(form: FormData) {
  const id = s(form, 'id')
  await mutate((db) => {
    let p = db.projects.find((x) => x.id === id)
    if (!p) {
      if (!s(form, 'name')) return
      p = { id: newId('pr_'), name: '', area: 'work', lastStep: '', nextStep: '', updatedAt: nowStamp() }
      db.projects.push(p)
    }
    p.name = s(form, 'name') || p.name
    p.area = s(form, 'area') === 'personal' ? 'personal' : 'work'
    p.lastStep = s(form, 'lastStep')
    p.nextStep = s(form, 'nextStep')
    p.updatedAt = nowStamp()
  })
  refresh()
}

export async function archiveProject(form: FormData) {
  const id = s(form, 'id')
  await mutate((db) => {
    const p = db.projects.find((x) => x.id === id)
    if (p) p.archived = !p.archived
  })
  refresh()
}

// ---------------- habits ----------------

export async function toggleHabit(form: FormData) {
  const id = s(form, 'id')
  const date = s(form, 'date') || todayISO()
  const status = s(form, 'status') === 'skip' ? 'skip' : 'done'
  await mutate((db) => {
    const h = db.habits.find((x) => x.id === id)
    const goal = Math.max(1, h?.goal || 1)
    const i = db.habitLogs.findIndex((l) => l.habitId === id && l.date === date)
    const cur = i >= 0 ? db.habitLogs[i] : undefined
    if (status === 'skip') {
      if (cur?.status === 'skip') db.habitLogs.splice(i, 1)
      else if (cur) Object.assign(cur, { status: 'skip', count: 0 })
      else db.habitLogs.push({ habitId: id, date, status: 'skip' })
      return
    }
    // Counted habits step up one at a time; tapping a finished one clears the day.
    const have = cur && cur.status === 'done' ? (cur.count ?? goal) : cur?.count ?? 0
    if (cur?.status === 'done' && have >= goal) {
      db.habitLogs.splice(i, 1)
      return
    }
    const next = Math.min(goal, have + 1)
    if (cur) Object.assign(cur, { status: 'done', count: next })
    else db.habitLogs.push({ habitId: id, date, status: 'done', count: next })
  })
  refresh()
}

/** Step a counted habit back by one. */
export async function undoHabitStep(form: FormData) {
  const id = s(form, 'id')
  const date = s(form, 'date') || todayISO()
  await mutate((db) => {
    const i = db.habitLogs.findIndex((l) => l.habitId === id && l.date === date)
    if (i < 0) return
    const h = db.habits.find((x) => x.id === id)
    const goal = Math.max(1, h?.goal || 1)
    const n = (db.habitLogs[i].count ?? goal) - 1
    if (n <= 0) db.habitLogs.splice(i, 1)
    else db.habitLogs[i].count = n
  })
  refresh()
}

export async function saveHabit(form: FormData) {
  const id = s(form, 'id')
  const kind = s(form, 'kind')
  let target: HabitTarget = { kind: 'daily' }
  if (kind === 'weekly') target = { kind: 'weekly', times: Math.max(1, Math.min(6, Number(s(form, 'times')) || 3)) }
  if (kind === 'days') {
    const days = [...new Set(form.getAll('days').map(Number).filter((d) => d >= 0 && d <= 6))]
    target = days.length === 7 || days.length === 0 ? { kind: 'daily' } : { kind: 'days', days }
  }
  const groupId = await (async () => {
    const g = s(form, 'groupId')
    const newGroup = s(form, 'newGroup')
    return g || newGroup ? { g, newGroup } : null
  })()
  await mutate((db) => {
    let h = db.habits.find((x) => x.id === id)
    if (!h) {
      if (!s(form, 'name')) return
      h = { id: newId('h_'), name: '', icon: 'circle-check', target, createdAt: nowStamp() }
      db.habits.push(h)
    }
    h.name = s(form, 'name') || h.name
    h.icon = s(form, 'icon') || h.icon
    h.target = target
    h.nudgeTime = s(form, 'nudgeTime') || undefined
    const goal = Math.round(Number(s(form, 'goal')) || 1)
    h.goal = goal > 1 ? Math.min(goal, 99) : undefined
    h.unit = h.goal ? s(form, 'unit') || undefined : undefined
    if (form.has('groupField')) {
      if (groupId?.newGroup) {
        const ex = db.projects.find((p) => !p.archived && p.name.toLowerCase() === groupId.newGroup.toLowerCase())
        if (ex) h.groupId = ex.id
        else {
          const pid = newId('pr_')
          db.projects.push({ id: pid, name: groupId.newGroup, area: 'personal', kind: 'group', lastStep: '', nextStep: '', updatedAt: nowStamp() })
          h.groupId = pid
        }
      } else h.groupId = groupId?.g || undefined
    }
  })
  refresh()
  goBack(form)
}

/** Tick every habit in a group for the day (a routine done in one go). */
export async function completeHabitGroup(form: FormData) {
  const groupId = s(form, 'groupId')
  const date = s(form, 'date') || todayISO()
  const undo = s(form, 'undo') === '1'
  await mutate((db) => {
    for (const h of db.habits.filter((x) => !x.archived && (x.groupId || '') === groupId)) {
      const i = db.habitLogs.findIndex((l) => l.habitId === h.id && l.date === date)
      if (undo) {
        if (i >= 0) db.habitLogs.splice(i, 1)
        continue
      }
      const goal = Math.max(1, h.goal || 1)
      if (i >= 0) Object.assign(db.habitLogs[i], { status: 'done', count: goal })
      else db.habitLogs.push({ habitId: h.id, date, status: 'done', count: goal })
    }
  })
  refresh()
}

export async function archiveHabit(form: FormData) {
  const id = s(form, 'id')
  await mutate((db) => {
    const h = db.habits.find((x) => x.id === id)
    if (h) h.archived = !h.archived
  })
  refresh()
}

// ---------------- people ----------------

export async function addPerson(form: FormData) {
  const name = s(form, 'name')
  if (!name) return
  const list = s(form, 'list')
  const id = await mutate((db) => {
    const p = findPersonByName(db, name) || createPerson(db, name)
    if (list) p.lists = [...new Set([...(p.lists || []), list])]
    return p.id
  })
  refresh()
  redirect(`/people/${id}`)
}

export async function updatePerson(form: FormData) {
  const id = s(form, 'id')
  await mutate((db) => {
    const p = db.people.find((x) => x.id === id)
    if (!p) return
    p.name = s(form, 'name') || p.name
    p.aliases = s(form, 'aliases').split(',').map((a) => a.trim()).filter(Boolean)
    p.birthday = normalizeBirthday(s(form, 'birthday'))
    if (p.birthday && !db.events.some((e) => e.personId === p.id && /birthday/i.test(e.title))) {
      const date = p.birthday.startsWith('--') ? `2000-${p.birthday.slice(2)}` : p.birthday
      const steps = STEP_TEMPLATES.birthday.map((st) => ({ ...st, id: newId('st_') }))
      const ev = { id: newId('e_'), personId: p.id, title: `${p.name}'s birthday`, date, yearly: true, leadDays: 7, steps, createdAt: nowStamp() }
      db.events.push(ev)
      syncEventSteps(db, todayISO(), ev.id)
    }
    p.phone = s(form, 'phone') || undefined
    p.email = s(form, 'email') || undefined
    const goal = Number(s(form, 'contactGoalDays'))
    p.contactGoalDays = goal > 0 ? goal : undefined
    p.notesMd = normalizeMd(p.notesMd, personMeta(p), todayISO())
  })
  refresh()
}

export async function deletePerson(form: FormData) {
  const id = s(form, 'id')
  await mutate((db) => {
    db.people = db.people.filter((p) => p.id !== id)
    db.events = db.events.filter((e) => e.personId !== id)
    for (const t of db.tasks) if (t.personId === id) t.personId = undefined
  })
  refresh()
  redirect('/people')
}

export async function talkedToday(form: FormData) {
  const id = s(form, 'id')
  await mutate((db) => {
    const p = db.people.find((x) => x.id === id)
    if (p) {
      p.lastTalked = todayISO()
      if (s(form, 'clearOwe')) p.oweUpdate = null
    }
  })
  refresh()
}

export async function setOwe(form: FormData) {
  const id = s(form, 'id')
  const text = s(form, 'text')
  await mutate((db) => {
    const p = db.people.find((x) => x.id === id)
    if (p) p.oweUpdate = text ? { text, since: p.oweUpdate?.since || todayISO() } : null
  })
  refresh()
}

export interface NoteDraft {
  section: string
  text: string
}

export async function previewPersonNote(personId: string, text: string, section: string): Promise<NoteDraft[]> {
  const db = await loadDb()
  const p = db.people.find((x) => x.id === personId)
  if (!p || !text.trim()) return []
  const forced = section && section !== 'Auto' ? section : undefined
  if (aiEnabled) {
    // each line is its own entry, so classify them one by one
    const per = await Promise.all(
      splitLines(text).map(async (line) => {
        const { items, by } = await parseCapture(`Notes about ${p.name}: ${line}`, db.people, forced)
        const notes = items.filter((i): i is Extract<ParsedItem, { kind: 'person_note' }> => i.kind === 'person_note')
        return by === 'ai' && notes.length ? notes.map((n) => ({ section: forced || n.section, text: n.text })) : null
      }),
    )
    if (per.every(Boolean)) return per.flat() as NoteDraft[]
  }
  return splitClauses(text).map((c) => {
    const n = classifyNote(c)
    return { section: forced || n.section, text: n.text }
  })
}

export async function savePersonNotes(personId: string, notes: NoteDraft[]): Promise<string[]> {
  const results = await mutate((db) => {
    const p = db.people.find((x) => x.id === personId)
    if (!p) return []
    return notes.filter((n) => n.text.trim()).map((n) => {
      const r = addPersonNote(db, p, n.section, n.text)
      return `${n.text}: ${r === 'refreshed' ? 'already there, date updated' : r === 'moved' ? 'saved, old opposite moved to History' : 'saved'}`
    })
  })
  refresh()
  return results
}

export async function saveRawMd(form: FormData) {
  const id = s(form, 'id')
  const md = String(form.get('md') ?? '')
  await mutate((db) => {
    const p = db.people.find((x) => x.id === id)
    if (!p) return
    saveVersion(p)
    p.notesMd = normalizeMd(md, personMeta(p), todayISO())
  })
  refresh()
}

export async function restoreVersion(form: FormData) {
  const id = s(form, 'id')
  const at = s(form, 'at')
  await mutate((db) => {
    const p = db.people.find((x) => x.id === id)
    const v = p?.noteVersions.find((x) => x.at === at)
    if (!p || !v) return
    saveVersion(p)
    p.notesMd = v.md
  })
  refresh()
}

// ---------------- events & gifts ----------------

export async function saveEvent(form: FormData) {
  const id = s(form, 'id')
  const date = s(form, 'date')
  if (!date && !id) return
  await mutate((db) => {
    let e = db.events.find((x) => x.id === id)
    if (!e) {
      e = { id: newId('e_'), title: '', date, yearly: false, leadDays: 7, createdAt: nowStamp() }
      db.events.push(e)
    }
    e.personId = form.has('personId') ? s(form, 'personId') || undefined : e.personId
    e.title = s(form, 'title') || e.title || 'Event'
    e.date = date || e.date
    e.yearly = form.get('yearly') === 'on'
    e.leadDays = Math.max(0, Number(s(form, 'leadDays')) || 7)
    // Gift is optional: only when the form says this event has one.
    const hasGift = form.has('hasGift') ? form.get('hasGift') === 'on' : Boolean(s(form, 'giftIdea'))
    const idea = s(form, 'giftIdea')
    e.gift = hasGift ? { idea: idea || 'Gift', stage: e.gift?.stage || 'idea' } : undefined
    if (form.has('step_title')) {
      const ids = form.getAll('step_id').map(String)
      const titles = form.getAll('step_title').map(String)
      const days = form.getAll('step_days').map(String)
      const times = form.getAll('step_time').map(String)
      e.steps = titles
        .map((t, i) => ({ id: ids[i] || newId('st_'), title: t.trim(), daysBefore: Math.max(0, Math.min(365, Number(days[i]) || 0)), time: times[i] || undefined }))
        .filter((st) => st.title)
    }
    syncEventSteps(db, todayISO(), e.id)
  })
  refresh()
  goBack(form)
}

export async function setGiftStage(form: FormData) {
  const id = s(form, 'id')
  const stage = s(form, 'stage') as GiftStage
  await mutate((db) => {
    const e = db.events.find((x) => x.id === id)
    if (!e?.gift) return
    e.gift.stage = stage
    if (stage === 'given') {
      const p = db.people.find((x) => x.id === e.personId)
      if (p) {
        saveVersion(p)
        p.notesMd = markGifted(p.notesMd, personMeta(p), e.gift.idea, e.title, todayISO())
      }
      // A yearly event rolls over: next year's gift starts fresh
      if (e.yearly) e.gift = undefined
    }
  })
  refresh()
}

export async function deleteEvent(form: FormData) {
  const id = s(form, 'id')
  await mutate((db) => {
    db.tasks = db.tasks.filter((t) => !(t.eventId === id && t.status !== 'done'))
    db.events = db.events.filter((e) => e.id !== id)
  })
  refresh()
}

export async function planGift(personId: string, budget: string, occasion: string): Promise<string> {
  const db = await loadDb()
  const p = db.people.find((x) => x.id === personId)
  if (!p) return 'Person not found.'
  if (aiEnabled) {
    try {
      return await suggestGifts(p.notesMd, budget, occasion)
    } catch (e) {
      console.error(e)
    }
  }
  // Without AI: build a shortlist straight from the notes
  const given = giftsGiven(p.notesMd).map((g) => g.toLowerCase())
  const wishes = unboughtWishes(p.notesMd).filter((w) => !given.includes(w.toLowerCase()))
  const likes = [...sectionBullets(p.notesMd, 'Likes'), ...sectionBullets(p.notesMd, 'Interests'), ...sectionBullets(p.notesMd, 'Food/Loves')]
  const avoid = [...sectionBullets(p.notesMd, 'Dislikes'), ...sectionBullets(p.notesMd, 'Food/Avoid')]
  const lines: string[] = []
  if (wishes.length) lines.push(`**From their wishlist:** ${wishes.slice(0, 3).join(', ')}`)
  if (likes.length) lines.push(`**Built around what they love:** ${likes.slice(0, 4).join(', ')}`)
  if (avoid.length) lines.push(`**Steer clear of:** ${avoid.join(', ')}`)
  if (given.length) lines.push(`**Already given:** ${given.join(', ')}`)
  if (!lines.length) lines.push('Add a few likes or wishlist items first, then try again.')
  lines.push('', '_Add an Anthropic API key to get 3 specific ideas with prices._')
  return lines.join('\n\n')
}

// ---------------- brain ----------------

export async function addIdea(form: FormData) {
  const text = s(form, 'text')
  if (!text) return
  await mutate((db) => {
    db.ideas.unshift({ id: newId('i_'), kind: s(form, 'kind') === 'note' ? 'note' : 'idea', text, createdAt: nowStamp() })
  })
  refresh()
  goBack(form)
}

export async function rateIdea(form: FormData) {
  const id = s(form, 'id')
  const v = s(form, 'worthIt') as 'yes' | 'maybe' | 'no'
  await mutate((db) => {
    const i = db.ideas.find((x) => x.id === id)
    if (i) i.worthIt = i.worthIt === v ? undefined : v
  })
  refresh()
}

export async function deleteIdea(form: FormData) {
  const id = s(form, 'id')
  await mutate((db) => {
    db.ideas = db.ideas.filter((x) => x.id !== id)
  })
  refresh()
}

export async function ask(question: string): Promise<string> {
  if (!aiEnabled) return 'Add ANTHROPIC_API_KEY to your .env to ask questions in plain language. Search works without it.'
  const db = await loadDb()
  const context = [
    ...db.people.map((p) =>
      [
        p.notesMd,
        p.lists?.length ? `Lists: ${p.lists.join(', ')}` : '',
        p.links?.length ? `Links: ${p.links.map((l) => `${l.label} ${l.url}`).join(', ')}` : '',
        p.email ? `Email: ${p.email}` : '',
      ]
        .filter(Boolean)
        .join('\n'),
    ),
    '# Open tasks',
    ...db.tasks
      .filter((t) => t.status !== 'done')
      .map((t) => {
        const group = taskGroupIds(t)
          .map((id) => db.projects.find((g) => g.id === id)?.name)
          .filter(Boolean)
          .join(', ')
        const who = db.people.find((x) => x.id === t.personId)?.name
        return `- ${t.reminder ? 'Reminder: ' : ''}${t.title} [${t.area}]${group ? ` in ${group}` : ''}${who ? ` for ${who}` : ''}${t.due ? ` due ${t.due}` : ''}${t.planned ? ` on ${t.planned}${t.time ? ` ${t.time}` : ''}` : ''}${t.waitingOn ? ` waiting on ${t.waitingOn}` : ''}${t.notes ? ` (${t.notes})` : ''}${t.link ? ` ${t.link}` : ''}`
      }),
    '# Task groups and projects',
    ...db.projects.map((p) => `- ${p.name}: last ${p.lastStep}; next ${p.nextStep}`),
    '# Ideas and notes',
    ...db.ideas.map((i) => `- ${i.text}`),
    '# Upcoming events',
    ...db.events.map((e) => `- ${e.title} on ${e.date}${e.gift ? ` (gift: ${e.gift.idea}, ${e.gift.stage})` : ''}`),
  ]
    .join('\n')
    .slice(0, 60000)
  try {
    return await askBrain(question, context)
  } catch (e) {
    return `Couldn't reach the AI: ${(e as Error).message}`
  }
}

export async function completeReview() {
  await mutate((db) => {
    const t = todayISO()
    if (!db.reviews.includes(t)) db.reviews.unshift(t)
  })
  refresh()
}

export async function loadDemoData() {
  await mutate((db) => {
    if (db.people.length || db.tasks.length || db.habits.length) return
    fillDemo(db)
  })
  refresh()
}

export async function savePushSub(sub: PushSub) {
  await mutate((db) => {
    db.pushSubs = db.pushSubs.filter((x) => x.endpoint !== sub.endpoint)
    db.pushSubs.push(sub)
  })
}

export async function removePushSub(endpoint: string) {
  await mutate((db) => {
    db.pushSubs = db.pushSubs.filter((x) => x.endpoint !== endpoint)
  })
}

export async function testPush(): Promise<string> {
  const n = await mutate((db) => sendPush(db, { title: 'Second Brain', body: 'Notifications are working.', url: '/' }))
  return n ? `Sent to ${n} device${n > 1 ? 's' : ''}.` : 'Nothing sent. Check the VAPID keys in your .env.'
}

// ---------------- people: lists and links ----------------

export async function addToList(form: FormData) {
  const id = s(form, 'id')
  const list = s(form, 'list').replace(/\s+/g, ' ')
  if (!list) return
  await mutate((db) => {
    const p = db.people.find((x) => x.id === id)
    if (!p) return
    // reuse the existing spelling of a list name
    const existing = db.people.flatMap((x) => x.lists || []).find((l) => l.toLowerCase() === list.toLowerCase())
    p.lists = [...new Set([...(p.lists || []), existing || list])]
  })
  refresh()
}

export async function removeFromList(form: FormData) {
  const id = s(form, 'id')
  const list = s(form, 'list')
  await mutate((db) => {
    const p = db.people.find((x) => x.id === id)
    if (p) p.lists = (p.lists || []).filter((l) => l !== list)
  })
  refresh()
}

export async function addPersonLink(form: FormData) {
  const id = s(form, 'id')
  // one link per line; a label only makes sense for a single link
  const urls = splitLines(s(form, 'url'))
    .map((u) => cleanUrl(u))
    .filter((u): u is string => Boolean(u))
  if (!urls.length) return
  const given = urls.length === 1 ? s(form, 'label') : ''
  await mutate((db) => {
    const p = db.people.find((x) => x.id === id)
    if (!p) return
    const add = urls.map((url) => {
      let label = given
      if (!label) {
        try {
          label = new URL(url).hostname.replace(/^www\./, '')
        } catch {
          label = url
        }
      }
      return { id: newId('l_'), label, url }
    })
    p.links = [...(p.links || []), ...add]
  })
  refresh()
}

export async function removePersonLink(form: FormData) {
  const id = s(form, 'id')
  const linkId = s(form, 'linkId')
  await mutate((db) => {
    const p = db.people.find((x) => x.id === id)
    if (p) p.links = (p.links || []).filter((l) => l.id !== linkId)
  })
  refresh()
}

// ---------------- task groups ----------------

export async function addTaskGroup(form: FormData) {
  const name = s(form, 'name')
  if (!name) return
  await mutate((db) => {
    db.projects.push({
      id: newId('pr_'),
      name,
      area: s(form, 'area') === 'personal' ? 'personal' : 'work',
      lastStep: '',
      nextStep: '',
      parentId: db.projects.some((p) => p.id === s(form, 'parentId')) ? s(form, 'parentId') : undefined,
      updatedAt: nowStamp(),
    })
  })
  refresh()
}

export async function moveTask(form: FormData) {
  const id = s(form, 'id')
  const g = parseGroups(form)
  await mutate((db) => {
    const t = db.tasks.find((x) => x.id === id)
    if (!t) return
    t.projectIds = g.length ? g : undefined
    t.projectId = g[0]
  })
  refresh()
}

export async function clearDone(form: FormData) {
  const projectId = s(form, 'projectId')
  await mutate((db) => {
    const ids = new Set([projectId, ...db.projects.filter((p) => projectId && p.parentId === projectId).map((p) => p.id)])
    db.tasks = db.tasks.filter((t) => {
      if (t.status !== 'done') return true
      const groups = taskGroupIds(t)
      if (!groups.length) return !ids.has('')
      const left = groups.filter((g) => !ids.has(g))
      if (left.length === groups.length) return true
      if (!left.length) return false // only in cleared groups: remove it
      t.projectIds = left // still belongs elsewhere: just leave this group
      t.projectId = left[0]
      return true
    })
  })
  refresh()
}

// ---------------- inline create (from "+ New…" in pickers) ----------------

export async function createGroupInline(name: string, area: 'work' | 'personal' = 'personal', kind: 'group' | 'trip' = 'group'): Promise<{ id: string; name: string } | null> {
  const n = name.trim()
  if (!n) return null
  const id = await mutate((db) => {
    const existing = db.projects.find((p) => !p.archived && p.name.toLowerCase() === n.toLowerCase())
    if (existing) return existing.id
    const pid = newId('pr_')
    db.projects.push({ id: pid, name: n, area, kind, lastStep: '', nextStep: '', updatedAt: nowStamp() })
    return pid
  })
  refresh()
  return { id, name: n }
}

export async function createPersonInline(name: string): Promise<{ id: string; name: string } | null> {
  const n = name.trim()
  if (!n) return null
  const p = await mutate((db) => findPersonByName(db, n) || createPerson(db, n))
  refresh()
  return { id: p.id, name: p.name }
}

// ---------------- task controls (called from client buttons) ----------------

export async function setTaskDone(id: string, done: boolean) {
  await mutate((db) => {
    const t = db.tasks.find((x) => x.id === id)
    if (!t) return
    if (done) {
      t.status = 'done'
      t.doneAt = nowStamp()
    } else {
      t.status = t.waitingOn ? 'waiting' : 'todo'
      t.doneAt = undefined
    }
  })
  refresh()
}

export async function setTaskPinned(id: string, pinned: boolean) {
  await mutate((db) => {
    const t = db.tasks.find((x) => x.id === id)
    if (t) t.pinned = pinned
  })
  refresh()
}

// Quick add sheet: a note about someone, sorted into their file by the rules classifier.
export async function quickNote(form: FormData) {
  const text = s(form, 'text')
  const personId = s(form, 'personId')
  const newName = s(form, 'newName')
  if (!text || (!personId && !newName)) return
  const id = await mutate((db) => {
    const p = db.people.find((x) => x.id === personId) || findPersonByName(db, newName) || createPerson(db, newName)
    for (const clause of splitClauses(text)) {
      const n = classifyNote(clause)
      addPersonNote(db, p, n.section, n.text)
    }
    if (form.get('talked') === 'on') p.lastTalked = todayISO()
    return p.id
  })
  refresh()
  redirect(`/people/${id}`)
}

// ---------------- trips (a group with dates, itinerary and prerequisites) ----------------

const COMMON_PREP = ['ID or passport', 'Tickets booked', 'Stay booked', 'Travel insurance', 'Cash and cards', 'Chargers and adapters', 'Medicines', 'Pack bags']

export async function saveTrip(form: FormData) {
  const id = s(form, 'id')
  const name = s(form, 'name')
  const tripId = await mutate((db) => {
    let p = db.projects.find((x) => x.id === id)
    if (!p) {
      if (!name) return ''
      p = { id: newId('pr_'), name, area: 'personal', kind: 'trip', lastStep: '', nextStep: '', updatedAt: nowStamp(), itinerary: [], checklist: [] }
      db.projects.push(p)
      if (form.get('starter') === 'on') p.checklist = COMMON_PREP.map((text) => ({ id: newId('ck_'), text, done: false }))
    }
    p.kind = 'trip'
    p.name = name || p.name
    p.destination = s(form, 'destination') || undefined
    p.startDate = s(form, 'startDate') || undefined
    p.endDate = s(form, 'endDate') || p.startDate
    if (p.startDate && p.endDate && p.endDate < p.startDate) p.endDate = p.startDate
    if (form.has('notes')) p.notes = s(form, 'notes') || undefined
    if (form.has('area')) p.area = s(form, 'area') === 'work' ? 'work' : 'personal'
    p.updatedAt = nowStamp()
    return p.id
  })
  refresh()
  if (!id && tripId) redirect(`/trips/${tripId}`)
}

export async function convertToTrip(form: FormData) {
  const id = s(form, 'id')
  await mutate((db) => {
    const p = db.projects.find((x) => x.id === id)
    if (p) {
      p.kind = p.kind === 'trip' ? 'group' : 'trip'
      p.parentId = undefined
    }
  })
  refresh()
  if (s(form, 'open')) redirect(`/trips/${id}`)
}

export async function addPrep(form: FormData) {
  const id = s(form, 'id')
  const lines = s(form, 'text').split('\n').map((x) => x.trim()).filter(Boolean)
  const common = form.get('common') === '1'
  await mutate((db) => {
    const p = db.projects.find((x) => x.id === id)
    if (!p) return
    const have = new Set((p.checklist || []).map((c) => c.text.toLowerCase()))
    const add = (common ? COMMON_PREP : lines).filter((t) => !have.has(t.toLowerCase()))
    p.checklist = [...(p.checklist || []), ...add.map((text) => ({ id: newId('ck_'), text, done: false }))]
  })
  refresh()
}

export async function togglePrep(id: string, itemId: string, done: boolean) {
  await mutate((db) => {
    const c = db.projects.find((x) => x.id === id)?.checklist?.find((x) => x.id === itemId)
    if (c) c.done = done
  })
  refresh()
}

export async function removePrep(form: FormData) {
  const id = s(form, 'id')
  const itemId = s(form, 'itemId')
  await mutate((db) => {
    const p = db.projects.find((x) => x.id === id)
    if (p) p.checklist = (p.checklist || []).filter((c) => c.id !== itemId)
  })
  refresh()
}

export async function addStop(form: FormData) {
  const id = s(form, 'id')
  const text = s(form, 'text')
  if (!text) return
  await mutate((db) => {
    const p = db.projects.find((x) => x.id === id)
    if (!p) return
    p.itinerary = [...(p.itinerary || []), { id: newId('it_'), text, date: s(form, 'date') || undefined, time: s(form, 'time') || undefined, place: s(form, 'place') || undefined }]
  })
  refresh()
}

export async function removeStop(form: FormData) {
  const id = s(form, 'id')
  const stopId = s(form, 'stopId')
  await mutate((db) => {
    const p = db.projects.find((x) => x.id === id)
    if (p) p.itinerary = (p.itinerary || []).filter((x) => x.id !== stopId)
  })
  refresh()
}

export async function linkGroup(form: FormData) {
  const tripId = s(form, 'tripId')
  const groupId = s(form, 'groupId')
  await mutate((db) => {
    const g = db.projects.find((x) => x.id === groupId)
    if (g && g.id !== tripId) g.parentId = s(form, 'unlink') ? undefined : tripId
  })
  refresh()
}

export async function toggleTaskNoteLine(id: string, line: number, done: boolean) {
  await mutate((db) => {
    const t = db.tasks.find((x) => x.id === id)
    if (!t?.notes) return
    const lines = t.notes.split('\n')
    if (!/^- \[[ xX]\]/.test(lines[line] || '')) return
    lines[line] = lines[line].replace(/^- \[[ xX]\]/, done ? '- [x]' : '- [ ]')
    t.notes = lines.join('\n')
  })
  refresh()
}

// ---------------- edit a task from anywhere ----------------

export async function getTaskForEdit(id: string) {
  const db = await loadDb()
  const task = db.tasks.find((t) => t.id === id)
  if (!task) return null
  return { task, groups: groupOptions(db), people: personOptions(db) }
}

/** Same as updateTask but callable from the edit sheet without a page reload. */
export async function saveTaskSheet(form: FormData) {
  await updateTask(form)
}

export async function deleteTaskById(id: string) {
  let removed: Task | undefined
  await mutate((db) => {
    removed = db.tasks.find((x) => x.id === id)
    db.tasks = db.tasks.filter((x) => x.id !== id)
  })
  refresh()
  return removed ?? null
}

export async function restoreTask(task: Task) {
  await mutate((db) => {
    if (!db.tasks.some((t) => t.id === task.id)) db.tasks.push(task)
  })
  refresh()
}

// ---------------- mood ----------------

const listOf = (f: FormData, k: string) => [...new Set(f.getAll(k).map((v) => String(v).trim().toLowerCase()).filter(Boolean))]

export async function logMood(form: FormData) {
  const mood = Number(s(form, 'mood'))
  if (!(mood >= 1 && mood <= 5)) return
  const id = s(form, 'id')
  const extraTriggers = s(form, 'newTrigger')
    .split(',')
    .map((x) => x.trim().toLowerCase())
    .filter(Boolean)
  await mutate((db) => {
    const triggers = [...new Set([...listOf(form, 'triggers'), ...extraTriggers])]
    const energy = Number(s(form, 'energy'))
    const entry = {
      mood: mood as 1 | 2 | 3 | 4 | 5,
      energy: energy >= 1 && energy <= 3 ? (energy as 1 | 2 | 3) : undefined,
      feelings: listOf(form, 'feelings'),
      triggers,
      text: s(form, 'text') || undefined,
    }
    const existing = db.moods.find((m) => m.id === id)
    if (existing) Object.assign(existing, entry)
    else db.moods.push({ id: newId('m_'), date: s(form, 'date') || todayISO(), time: s(form, 'time') || nowHourMinute(), createdAt: nowStamp(), ...entry })
    // Remember new triggers so they show as chips next time.
    const known = new Set(db.profile.moodTriggers || [])
    for (const t of extraTriggers) known.add(t)
    db.profile.moodTriggers = [...known]
  })
  refresh()
  goBack(form)
}

export async function deleteMood(form: FormData) {
  const id = s(form, 'id')
  await mutate((db) => {
    db.moods = db.moods.filter((m) => m.id !== id)
  })
  refresh()
}

// ---------------- food and places ----------------

export async function logFood(form: FormData) {
  const dish = s(form, 'dish')
  if (!dish) return
  const id = s(form, 'id')
  await mutate((db) => {
    let placeId = s(form, 'placeId') || undefined
    const newPlace = s(form, 'newPlace')
    if (placeId === '__new__') placeId = undefined
    if (newPlace) {
      const ex = db.places.find((p) => p.name.toLowerCase() === newPlace.toLowerCase())
      if (ex) placeId = ex.id
      else {
        placeId = newId('pl_')
        const kind = (s(form, 'placeKind') || 'restaurant') as 'restaurant'
        db.places.push({ id: placeId, name: newPlace, kind, area: s(form, 'placeArea') || undefined, createdAt: nowStamp() })
      }
    }
    const rating = Number(s(form, 'rating'))
    const price = Number(s(form, 'price'))
    const again = s(form, 'again')
    const entry = {
      dish,
      placeId,
      date: s(form, 'date') || todayISO(),
      rating: rating >= 1 && rating <= 5 ? (rating as 1 | 2 | 3 | 4 | 5) : undefined,
      again: again === 'yes' || again === 'maybe' || again === 'no' ? (again as 'yes') : undefined,
      price: price > 0 ? price : undefined,
      withIds: form.getAll('withIds').map(String).filter(Boolean),
      notes: s(form, 'notes') || undefined,
    }
    const ex = db.food.find((f) => f.id === id)
    if (ex) Object.assign(ex, entry)
    else db.food.push({ id: newId('f_'), createdAt: nowStamp(), ...entry })
  })
  refresh()
  goBack(form)
}

export async function deleteFood(form: FormData) {
  const id = s(form, 'id')
  await mutate((db) => {
    db.food = db.food.filter((f) => f.id !== id)
  })
  refresh()
}

export async function savePlace(form: FormData) {
  const id = s(form, 'id')
  await mutate((db) => {
    const p = db.places.find((x) => x.id === id)
    if (!p) return
    p.name = s(form, 'name') || p.name
    p.area = s(form, 'area') || undefined
    p.kind = (s(form, 'kind') || p.kind) as 'restaurant'
    p.mapsUrl = cleanUrl(s(form, 'mapsUrl')) || undefined
  })
  refresh()
}

export async function deletePlace(form: FormData) {
  const id = s(form, 'id')
  await mutate((db) => {
    db.places = db.places.filter((p) => p.id !== id)
    for (const f of db.food) if (f.placeId === id) f.placeId = undefined
  })
  refresh()
  redirect('/food')
}

// ---------------- profile and settings ----------------

export async function saveProfile(form: FormData) {
  await mutate((db) => {
    if (form.has('name')) db.profile.name = s(form, 'name') || undefined
    if (form.has('emoji')) db.profile.emoji = s(form, 'emoji') || undefined
    if (form.has('weekStart')) db.profile.weekStart = s(form, 'weekStart') === '0' ? 0 : 1
    if (form.has('homeField')) {
      const shown = new Set(form.getAll('home').map(String))
      db.profile.homeSections = HOME_SECTIONS.map((x) => x[0]).filter((k) => !shown.has(k))
    }
  })
  refresh()
}

export async function setTheme(theme: 'system' | 'light' | 'dark') {
  await mutate((db) => {
    db.profile.theme = theme
  })
  const jar = await cookies()
  jar.set('theme', theme, { path: '/', maxAge: 60 * 60 * 24 * 365, sameSite: 'lax' })
  refresh()
}

export async function getSidebarData() {
  const db = await loadDb()
  const today = todayISO()
  return {
    profile: db.profile,
    passwordOn: Boolean(process.env.APP_PASSWORD),
    counts: {
      tasks: db.tasks.filter((t) => t.status !== 'done').length,
      trips: db.projects.filter((p) => p.kind === 'trip' && !p.archived && (p.endDate || '9999') >= today).length,
      people: db.people.length,
      food: db.food.length,
      moodToday: db.moods.some((m) => m.date === today),
    },
  }
}

export async function logout() {
  const jar = await cookies()
  jar.delete(COOKIE)
  redirect('/login')
}
