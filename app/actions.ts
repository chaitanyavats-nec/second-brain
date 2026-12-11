'use server'

import { revalidatePath } from 'next/cache'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { loadDb, mutate, newId } from '@/lib/db'
import { todayISO, nowStamp } from '@/lib/dates'
import { GiftStage, HabitTarget, ParsedItem, PushSub } from '@/lib/types'
import { aiEnabled, askBrain, parseCapture, suggestGifts } from '@/lib/ai'
import { classifyNote, splitClauses } from '@/lib/parse'
import { markGifted, normalizeMd, sectionBullets, unboughtWishes, giftsGiven } from '@/lib/personmd'
import { addPersonNote, applyItems, createPerson, findPersonByName, personMeta, saveVersion } from '@/lib/logic'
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
  const out = [...new Set(raw.split(/[\n,\s]+/).map((x) => cleanUrl(x)).filter(Boolean) as string[])]
  return out.length ? out : undefined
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
      projectId: s(form, 'projectId') || undefined,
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
    t.projectId = s(form, 'projectId') || undefined
    t.notes = s(form, 'notes') || undefined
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
    const i = db.habitLogs.findIndex((l) => l.habitId === id && l.date === date)
    if (i >= 0 && db.habitLogs[i].status === status) db.habitLogs.splice(i, 1)
    else if (i >= 0) db.habitLogs[i].status = status
    else db.habitLogs.push({ habitId: id, date, status })
  })
  refresh()
}

export async function saveHabit(form: FormData) {
  const id = s(form, 'id')
  const kind = s(form, 'kind')
  let target: HabitTarget = { kind: 'daily' }
  if (kind === 'weekly') target = { kind: 'weekly', times: Math.max(1, Math.min(7, Number(s(form, 'times')) || 3)) }
  if (kind === 'days') {
    const days = form.getAll('days').map(Number).filter((d) => d >= 0 && d <= 6)
    target = { kind: 'days', days: days.length ? days : [1, 2, 3, 4, 5] }
  }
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
  })
  refresh()
  goBack(form)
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
      db.events.push({ id: newId('e_'), personId: p.id, title: `${p.name}'s birthday`, date, yearly: true, leadDays: 7, createdAt: nowStamp() })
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
    const { items, by } = await parseCapture(`Notes about ${p.name}: ${text}`, db.people, forced)
    const notes = items.filter((i): i is Extract<ParsedItem, { kind: 'person_note' }> => i.kind === 'person_note')
    if (by === 'ai' && notes.length) return notes.map((n) => ({ section: forced || n.section, text: n.text }))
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
    e.personId = s(form, 'personId') || e.personId
    e.title = s(form, 'title') || e.title || 'Event'
    e.date = date || e.date
    e.yearly = form.get('yearly') === 'on'
    e.leadDays = Math.max(0, Number(s(form, 'leadDays')) || 7)
    const idea = s(form, 'giftIdea')
    e.gift = idea ? { idea, stage: e.gift?.stage || 'idea' } : undefined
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
        const group = db.projects.find((g) => g.id === t.projectId)?.name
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
  const url = cleanUrl(s(form, 'url'))
  if (!url) return
  await mutate((db) => {
    const p = db.people.find((x) => x.id === id)
    if (!p) return
    let label = s(form, 'label')
    if (!label) {
      try {
        label = new URL(url).hostname.replace(/^www\./, '')
      } catch {
        label = url
      }
    }
    p.links = [...(p.links || []), { id: newId('l_'), label, url }]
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
  const projectId = s(form, 'projectId')
  await mutate((db) => {
    const t = db.tasks.find((x) => x.id === id)
    if (t) t.projectId = projectId || undefined
  })
  refresh()
}

export async function clearDone(form: FormData) {
  const projectId = s(form, 'projectId')
  await mutate((db) => {
    const ids = new Set([projectId, ...db.projects.filter((p) => projectId && p.parentId === projectId).map((p) => p.id)])
    db.tasks = db.tasks.filter((t) => !(t.status === 'done' && ids.has(t.projectId || '')))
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
