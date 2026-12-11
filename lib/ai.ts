import { HabitTarget, ParsedItem, Person } from './types'
import { SECTION_KEYS } from './personmd'
import { parseRules } from './parse'
import { todayISO, weekdayShort } from './dates'

const KEY = process.env.ANTHROPIC_API_KEY
const MODEL = process.env.ANTHROPIC_MODEL || 'claude-haiku-5-5'

export const aiEnabled = Boolean(KEY)

async function ask(system: string, user: string, maxTokens = 1200): Promise<string> {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': KEY!,
      'anthropic-version': '2023-06-01',
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: maxTokens,
      system,
      messages: [{ role: 'user', content: user }],
    }),
    cache: 'no-store',
  })
  if (!res.ok) throw new Error(`AI request failed: ${res.status} ${await res.text()}`)
  const data = (await res.json()) as { content: { type: string; text?: string }[] }
  return data.content.map((c) => c.text || '').join('')
}

function extractJson(text: string): unknown {
  const start = text.indexOf('[')
  const end = text.lastIndexOf(']')
  if (start < 0 || end < start) throw new Error('No JSON array in AI reply')
  return JSON.parse(text.slice(start, end + 1))
}

const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s)
const str = (s: unknown) => (typeof s === 'string' ? s.trim() : '')

function validTarget(t: unknown): HabitTarget {
  const x = t as { kind?: string; times?: number; days?: number[] }
  if (x?.kind === 'weekly' && typeof x.times === 'number') return { kind: 'weekly', times: Math.max(1, Math.min(7, x.times)) }
  if (x?.kind === 'days' && Array.isArray(x.days)) return { kind: 'days', days: x.days.filter((d) => d >= 0 && d <= 6) }
  return { kind: 'daily' }
}

function clean(items: unknown): ParsedItem[] {
  if (!Array.isArray(items)) return []
  const out: ParsedItem[] = []
  for (const raw of items) {
    const i = raw as Record<string, unknown>
    switch (i.kind) {
      case 'task':
        if (str(i.title))
          out.push({
            kind: 'task',
            title: str(i.title),
            area: i.area === 'work' ? 'work' : 'personal',
            due: isDate(i.due) ? i.due : undefined,
            planned: isDate(i.planned) ? i.planned : undefined,
            waitingOn: str(i.waitingOn) || undefined,
          })
        break
      case 'person_note':
        if (str(i.personName) && str(i.text))
          out.push({
            kind: 'person_note',
            personName: str(i.personName),
            section: SECTION_KEYS.includes(str(i.section)) ? str(i.section) : 'Notes',
            text: str(i.text),
          })
        break
      case 'event':
        if (str(i.title) && isDate(i.date))
          out.push({
            kind: 'event',
            title: str(i.title),
            date: i.date,
            personName: str(i.personName) || undefined,
            leadDays: typeof i.leadDays === 'number' ? i.leadDays : 7,
            giftIdea: str(i.giftIdea) || undefined,
            yearly: Boolean(i.yearly),
          })
        break
      case 'habit':
        if (str(i.name)) out.push({ kind: 'habit', name: str(i.name), target: validTarget(i.target) })
        break
      case 'talked':
        if (str(i.personName)) out.push({ kind: 'talked', personName: str(i.personName) })
        break
      case 'owe_update':
        if (str(i.personName)) out.push({ kind: 'owe_update', personName: str(i.personName), text: str(i.text) || 'Send an update' })
        break
      case 'contact_goal':
        if (str(i.personName) && typeof i.days === 'number') out.push({ kind: 'contact_goal', personName: str(i.personName), days: i.days })
        break
      case 'idea':
        if (str(i.text)) out.push({ kind: 'idea', text: str(i.text) })
        break
    }
  }
  return out
}

function parserPrompt(people: Person[], today: string, forceSection?: string) {
  return `You turn quick notes from a busy person into structured records for their personal "second brain" app.
Today is ${today} (${weekdayShort(today)}). Dates are YYYY-MM-DD. Weeks start Monday.
Known people: ${people.map((p) => [p.name, ...p.aliases].join(' / ')).join('; ') || 'none yet'}.
Use a known person's exact name when the note refers to them (first names, nicknames, possessives).

Reply with ONLY a JSON array. Each element is one of:
{"kind":"task","title":"...","area":"work"|"personal","due":"YYYY-MM-DD"?,"planned":"YYYY-MM-DD"?,"waitingOn":"..."?}
  - "due" for deadlines ("by Friday"), "planned" for the day they intend to do it ("on Friday", "tomorrow").
  - waitingOn when they're waiting for someone else.
{"kind":"person_note","personName":"...","section":"<one of: ${SECTION_KEYS.join(', ')}>","text":"..."}
  - One fact per element, rewritten as a short noun phrase bullet ("Matcha (lately)", "Film camera", "Coriander", "Ring size 6").
  - Food likes go to Food/Loves, food dislikes/allergies to Food/Avoid. Things they want to own go to Wishlist.
{"kind":"event","title":"...","date":"YYYY-MM-DD","personName":"..."?,"leadDays":7,"giftIdea":"..."?,"yearly":true|false}
  - Birthdays/anniversaries are yearly. leadDays = days before the event to order a gift (default 7).
{"kind":"habit","name":"...","target":{"kind":"daily"}|{"kind":"weekly","times":N}|{"kind":"days","days":[0-6, Sunday=0]}}
{"kind":"talked","personName":"..."} — they spoke with someone (also add person_note items for any news).
{"kind":"owe_update","personName":"...","text":"what to tell them"}
{"kind":"contact_goal","personName":"...","days":N} — "call Mom every Sunday" → 7.
{"kind":"idea","text":"..."} — app ideas, random thoughts to park.
${forceSection ? `\nThe user chose the section "${forceSection}": every person_note you return must use that section.` : ''}
Split a sentence with several facts into several elements. Never invent facts.`
}

export async function parseCapture(input: string, people: Person[], forceSection?: string): Promise<{ items: ParsedItem[]; by: 'ai' | 'rules' }> {
  const today = todayISO()
  if (KEY) {
    try {
      const reply = await ask(parserPrompt(people, today, forceSection), input)
      const items = clean(extractJson(reply))
      if (items.length) return { items, by: 'ai' }
    } catch (e) {
      console.error('[ai] parse failed, using rules:', (e as Error).message)
    }
  }
  return { items: parseRules(input, people, today), by: 'rules' }
}

export async function suggestGifts(personMd: string, budget: string, occasion: string): Promise<string> {
  const system = `You help plan thoughtful gifts. Use only the facts in the person's notes. Suggest exactly 3 gift ideas as a markdown list.
For each: the gift, a rough price in INR, and one line on why it fits (cite the fact). Respect anything under Dislikes, Food: Avoid and Gifts given (no repeats). Keep it short.`
  return ask(system, `Occasion: ${occasion || 'not specified'}\nBudget: ${budget || 'flexible'}\n\nPerson notes:\n${personMd}`, 700)
}

export async function askBrain(question: string, context: string): Promise<string> {
  const system = `You answer questions about the user's own life using ONLY the notes provided (people files, tasks, ideas, projects).
If the answer isn't in the notes, say so plainly. Be brief: a sentence or a short list.`
  return ask(system, `Notes:\n${context}\n\nQuestion: ${question}`, 600)
}
