import { Area, HabitTarget, ParsedItem, Person } from './types'
import { findDate, todayISO, WEEKDAYS } from './dates'

/*
 * Rule-based parser: works offline with no API key.
 * When ANTHROPIC_API_KEY is set, lib/ai.ts is tried first and this is the fallback.
 */

const WORK_WORDS =
  /\b(client|meeting|call with|design|figma|deck|slides|mockup|wireframe|review|deploy|invoice|proposal|brief|handoff|junior|team|standup|sprint|website|landing page|logo|brand|feedback|presentation|deadline|office|ekahal|advensure|qa|ticket|pr|jira)\b/i

function areaOf(text: string): Area {
  return WORK_WORDS.test(text) ? 'work' : 'personal'
}

function cap(s: string) {
  const t = s.trim().replace(/^[,;:\-–\s]+|[,;:\-–\s.]+$/g, '')
  return t.charAt(0).toUpperCase() + t.slice(1)
}

function escapeRe(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/** Find a known person mentioned in the text (longest name wins). */
export function findPerson(text: string, people: Person[]): { name: string; match: string } | null {
  const names: { name: string; key: string }[] = []
  for (const p of people) {
    names.push({ name: p.name, key: p.name })
    const first = p.name.split(' ')[0]
    if (first !== p.name && first.length > 2) names.push({ name: p.name, key: first })
    for (const a of p.aliases) names.push({ name: p.name, key: a })
  }
  names.sort((a, b) => b.key.length - a.key.length)
  for (const n of names) {
    const re = new RegExp(`\\b${escapeRe(n.key)}('s|’s)?\\b`, 'i')
    const m = text.match(re)
    if (m) return { name: n.name, match: m[0] }
  }
  return null
}

const NOT_NAMES = new Set(
  (
    'i im ive id idea note thought today tomorrow tonight monday tuesday wednesday thursday friday saturday sunday ' +
    'january february march april may june july august september october november december jan feb mar apr jun jul aug sep sept oct nov dec ' +
    'call tell send pay buy order book email text meet finish review fix update get make plan check gym drink read waiting talked spoke met ' +
    'remind remember ask start stop go do the a an my our this that client team office project figma slack google whatsapp instagram ' +
    'birthday bday anniversary wedding party every daily weekly also and but he she they it we you'
  ).split(' '),
)

/** Guess a name we haven't seen before: "Arjun's", "Riya hates…", "call Mom", "for Meera". */
export function guessPerson(text: string): { name: string; match: string } | null {
  const ok = (n: string) => n.split(' ').every((w) => !NOT_NAMES.has(w.toLowerCase()))
  const tries: RegExp[] = [
    /\b([A-Z][a-z]+(?:\s[A-Z][a-z]+)?)(?:'s|’s)\b/,
    /^([A-Z][a-z]+(?:\s[A-Z][a-z]+)?)\s+(?:likes?|loves?|hates?|dislikes?|is|wants?|wears|prefers?|enjoys?|got|started|has|can'?t|doesn'?t|said|mentioned|adores|needs)\b/,
    /\b(?:[Cc]all|[Tt]ext|[Mm]essage|[Tt]ell|[Uu]pdate|[Mm]eet|[Pp]ing|[Vv]isit|for|with|to|[Ll]et)\s+([A-Z][a-z]+(?:\s[A-Z][a-z]+)?)\b/,
  ]
  for (const re of tries) {
    const m = text.match(re)
    if (!m) continue
    let name = m[1]
    if (!/^[A-Z]/.test(name)) continue
    // Keep a second capitalised word only if it also looks like a name
    const parts = name.split(' ')
    if (parts.length > 1 && !ok(parts[1])) name = parts[0]
    if (ok(name)) return { name, match: m[0].includes("'") || m[0].includes('’') ? m[0].match(/[A-Z][\w\s]*?(?:'s|’s)/)?.[0] || name : name }
  }
  return null
}

const NOTE_VERBS =
  /\b(likes?|loves?|hates?|dislikes?|can'?t stand|is into|obsessed with|allergic|wants?|wishes|wishlist|size|wears|prefers?|enjoys?|favou?rite|doesn'?t (like|eat|drink)|not a fan|vegetarian|vegan|started|moved|new job|has an? |is now|adores)\b/i

const FOOD =
  /\b(food|eats?|drinks?|coffee|tea|matcha|chai|chocolates?|cake|desserts?|sweets?|biryani|pizza|pasta|sushi|ramen|burgers?|coriander|cilantro|spicy|wine|beer|whisk(e)?y|cocktails?|cheese|mangoes|mango|paneer|dosa|idli|momos|ice ?cream|cuisine|vegan|vegetarian|non-?veg|seafood|prawns?|fish|chicken|mutton|eggs?|gluten|lactose|dairy|nuts|peanuts?|mushrooms?|onions?|garlic|brinjal|baked goods|bakery|snacks?|boba|bubble tea|filter coffee|kombucha)\b/i
const NEG = /\b(hates?|dislikes?|can'?t stand|not a fan|doesn'?t (like|eat|drink)|avoids?|allergic|intolerant|no more)\b/i

/** Decide the section of a single note clause and tidy it into a bullet. */
export function classifyNote(clause: string): { section: string; text: string } {
  const c = clause.toLowerCase()
  let section = 'Notes'
  if (/\b(don'?t (mention|bring up|ask about)|sensitive about|avoid talking|touchy about)\b/.test(c)) section = 'Topics to avoid'
  else if (/\b(prefers? (calls?|texts?|texting|voice notes?|whatsapp|emails?|in person|meeting)|hates (calls|phone calls|texting)|slow to reply)\b/.test(c)) section = 'How they like to talk'
  else if (FOOD.test(c) && NEG.test(c)) section = 'Food/Avoid'
  else if (FOOD.test(c)) section = 'Food/Loves'
  else if (NEG.test(c)) section = 'Dislikes'
  else if (/\b(wants?|wishes|wishlist|would love (a|an|to have)|been eyeing|needs an?)\b/.test(c) && !/\bwants to (visit|go|see|try|travel)\b/.test(c)) section = 'Wishlist'
  else if (/\b(size|wears|fits|xs|xl|ring|shoe|style|colou?rs?|aesthetic|earthy|minimal|oversized)\b/.test(c)) section = 'Style and sizes'
  else if (/\b(birthday|anniversary|born on)\b/.test(c)) section = 'Important dates'
  else if (/\b(wants to (visit|go|see|try|travel)|trip|travel|concerts?|gigs?|experiences?|workshop|spa|trek)\b/.test(c)) section = 'Experiences'
  else if (/\b(brother|sister|mom|mother|dad|father|wife|husband|partner|girlfriend|boyfriend|son|daughter|kids?|baby|dog|cat|pets?|puppy|kitten|parents|grandma|grandpa)\b/.test(c)) section = 'Family and pets'
  else if (/\b(started|starting|moved|moving|new job|joined|quit|graduat\w*|promot\w*|exams?|studying|got (a|an|the|engaged|married|into)|is now|going through)\b/.test(c)) section = 'Life right now'
  else if (/\b(into|plays?|playing|learning|hobby|obsessed with|collects?|reads?|reading|watches|fan of|follows)\b/.test(c)) section = 'Interests'
  else if (/\b(likes?|loves?|enjoys?|favou?rite|adores)\b/.test(c)) section = 'Likes'

  let text = clause.trim()
  const lately = /\b(lately|these days|recently|right now)\b/i.test(text) && ['Food/Loves', 'Likes', 'Interests'].includes(section)
  text = text.replace(/\b(lately|these days|recently|right now)\b/gi, '')
  const allergic = /\ballergic\b/i.test(text)
  text = text
    .replace(/^(she|he|they|her|his|their)\s+/i, '')
    .replace(
      /^(really |absolutely |kind of |kinda )?(likes?|loves?|hates?|dislikes?|enjoys?|adores|is into|into|is obsessed with|obsessed with|wants?( an?)?|wishes for|would love( an?)?|is eyeing|been eyeing|can'?t stand|is not a fan of|not a fan of|doesn'?t (like|eat|drink)|is allergic to|allergic to|prefers?|avoids?|favou?rite (is|are)?)\s+/i,
      '',
    )
  text = cap(text.replace(/\s{2,}/g, ' '))
  if (allergic) text += ' (allergic)'
  if (lately) text += ' (lately)'
  return { section, text }
}

/** One entry per line, with any bullet or dash at the start removed. */
export function splitLines(text: string): string[] {
  return text
    .split(/\n+/)
    .map((l) => l.replace(/^\s*[•\-*]\s*/, '').trim())
    .filter(Boolean)
}

export function splitClauses(text: string): string[] {
  return splitLines(text).flatMap((line) => clausesOf(line))
}

function clausesOf(text: string): string[] {
  return text
    .split(/[,;]|\s+and\s+(?=(?:she|he|they|likes?|loves?|hates?|wants?|is|into|obsessed|prefers?|dislikes?|can'?t)\b)|\.\s+/i)
    .map((s) => s.trim())
    .filter((s) => s.length > 1)
}

function habitIcon(name: string): string {
  const n = name.toLowerCase()
  if (/gym|workout|lift|exercise/.test(n)) return 'barbell'
  if (/run|walk|steps/.test(n)) return 'run'
  if (/water|hydrat/.test(n)) return 'droplet'
  if (/read|book/.test(n)) return 'book'
  if (/guitar|music|piano|sing/.test(n)) return 'music'
  if (/meditat|breath|mindful/.test(n)) return 'leaf'
  if (/protein|eat|meal|food|cook/.test(n)) return 'salad'
  if (/sleep|bed/.test(n)) return 'moon'
  if (/japanese|language|study|learn|duolingo/.test(n)) return 'language'
  if (/journal|write/.test(n)) return 'pencil'
  return 'circle-check'
}

function frequency(t: string): { target: HabitTarget; match: string } | null {
  let m: RegExpMatchArray | null
  if ((m = t.match(/\b(\d+)\s*(x|times)\s*(a|per|\/|every)\s*week\b/i)))
    return { target: { kind: 'weekly', times: Math.min(7, Number(m[1])) }, match: m[0] }
  if ((m = t.match(/\b(every ?day|daily|each day|every morning|every night|every evening)\b/i)))
    return { target: { kind: 'daily' }, match: m[0] }
  if ((m = t.match(/\bevery\s+((?:(?:sun|mon|tue|wed|thu|fri|sat)[a-z]*(?:\s*(?:,|and|&)\s*)?)+)/i))) {
    const days = [...m[1].toLowerCase().matchAll(/(sun|mon|tue|wed|thu|fri|sat)[a-z]*/g)].map((x) => WEEKDAYS[x[1]])
    if (days.length) return { target: { kind: 'days', days: [...new Set(days)].sort() }, match: m[0] }
  }
  if ((m = t.match(/\b(on\s+)?weekdays\b/i))) return { target: { kind: 'days', days: [1, 2, 3, 4, 5] }, match: m[0] }
  return null
}

function contactDays(t: string): number | null {
  if (/\bevery\s+(day)\b|\bdaily\b/i.test(t)) return 1
  if (/\bevery\s+(2|two)\s+weeks\b|\bfortnight/i.test(t)) return 14
  if (/\bevery\s+month\b|\bmonthly\b/i.test(t)) return 30
  if (/\bweekly\b|\bevery\s+(week|sun|mon|tue|wed|thu|fri|sat)/i.test(t)) return 7
  const m = t.match(/\bevery\s+(\d+)\s+days\b/i)
  return m ? Number(m[1]) : null
}

export function parseLine(line: string, people: Person[], today = todayISO()): ParsedItem[] {
  const text = line.trim()
  if (!text) return []
  const lower = text.toLowerCase()
  const person = findPerson(text, people) || guessPerson(text)

  // Idea / note
  let m = text.match(/^(app idea|idea|thought|note)\s*[:\-–]\s*(.+)$/i)
  if (m) return [{ kind: 'idea', text: cap(m[2]) }]

  // Talked to someone (+ optional news about them)
  m = text.match(/^(talked|spoke|met|caught up|called|chatted|texted)\s+(to|with)?\s*([A-Z][\w'’-]*(?:\s+[A-Z][\w'’-]*)?)/i)
  if (m) {
    const name = person?.name || m[3].replace(/('s|’s)$/, '')
    const rest = text.slice(m[0].length).replace(/^[\s,:-]+/, '')
    const items: ParsedItem[] = [{ kind: 'talked', personName: name }]
    for (const clause of splitClauses(rest)) {
      const { section, text: t } = classifyNote(clause)
      items.push({ kind: 'person_note', personName: name, section: section === 'Notes' ? 'Life right now' : section, text: t })
    }
    return items
  }

  // Contact goal: "call Mom every Sunday"
  if (person && /\b(call|text|message|meet|catch up|check in|visit|ping)\b/i.test(text)) {
    const days = contactDays(text)
    if (days) return [{ kind: 'contact_goal', personName: person.name, days }]
  }

  // Owe an update: "tell Riya how the interview went"
  m = text.match(/\b(tell|update|let)\s+([A-Z][\w'’-]*)(\s+know)?\b\s*(.*)$/i)
  if (m && (person || /^[A-Z]/.test(m[2])) && !findDate(text, today)) {
    const name = person?.name || m[2]
    let rest = m[4] || ''
    if (person) {
      const at = text.indexOf(person.match)
      if (at >= 0) rest = text.slice(at + person.match.length).replace(/^\s*know\b/i, '')
    }
    return [{ kind: 'owe_update', personName: name, text: cap(rest.replace(/^\s*(about|that|re)\s+/i, (x) => x)) || 'Send an update' }]
  }

  // Habit
  const freq = frequency(text)
  if (freq && !person) {
    const name = cap(text.replace(freq.match, '').replace(/\b(i want to|i should|start|go to|do)\b/gi, ''))
    return [{ kind: 'habit', name: name || 'New habit', target: freq.target }]
  }

  // Event (+ gift)
  const evMatch = lower.match(/\b(birthday|bday|b'day|anniversary|wedding|party|housewarming|baby shower|graduation|farewell|engagement)\b/)
  const date = findDate(text, today)
  if (evMatch && date) {
    const kind = evMatch[1].replace(/b'?day/, 'birthday')
    const name = person?.name
    const title = name ? `${name}'s ${kind}` : cap(kind)
    const gift = text.match(/\b(order|buy|get|gift|send)\s+(?:(?:her|him|them)\s+)?(?:an?\s+|the\s+|some\s+)?(.+?)(?=\s+for\b|\s+by\b|\s+before\b|,|$)/i)
    const items: ParsedItem[] = [
      {
        kind: 'event',
        title,
        date: date.date,
        personName: name,
        leadDays: 7,
        giftIdea: gift ? cap(gift[2]) : undefined,
        yearly: /birthday|anniversary/.test(kind),
      },
    ]
    // Extra facts in the same line: "he likes filter coffee"
    if (name) {
      for (const clause of splitClauses(text)) {
        if (NOTE_VERBS.test(clause) && !/\b(order|buy|gift)\b/i.test(clause)) {
          const n = classifyNote(clause.replace(new RegExp(`\\b${escapeRe(person!.match)}\\b`, 'i'), ''))
          items.push({ kind: 'person_note', personName: name, section: n.section, text: n.text })
        }
      }
    }
    return items
  }

  // Person notes: "Riya hates coriander, obsessed with matcha lately, wants a film camera"
  if (person && NOTE_VERBS.test(text)) {
    const body = text.replace(new RegExp(`\\b${escapeRe(person.match)}\\b`, 'i'), '').trim()
    return splitClauses(body).map((clause) => {
      const n = classifyNote(clause)
      return { kind: 'person_note' as const, personName: person.name, section: n.section, text: n.text }
    })
  }

  // Waiting on someone
  m = text.match(/\bwaiting\s+(on|for)\s+(.+?)(?=\s+(to|for|about|re)\b|,|$)/i)
  if (m) {
    const rest = text.replace(m[0], '').replace(/^\s*(i'?m\s+)?/i, '').replace(/^\s*(to|for|about|re)\s+/i, '')
    const title = cap(rest) || `Hear back from ${cap(m[2])}`
    return [{ kind: 'task', title, area: areaOf(text), waitingOn: cap(m[2]), ...dateFields(text, today) }]
  }

  // Default: a task
  let title = text
  if (date) title = title.replace(new RegExp(`\\b(by|before|due|on|until|till)?\\s*${escapeRe(date.match)}`, 'i'), '')
  return [{ kind: 'task', title: cap(title) || cap(text), area: areaOf(text), ...dateFields(text, today) }]
}

function dateFields(text: string, today: string): { due?: string; planned?: string } {
  const d = findDate(text, today)
  if (!d) return {}
  return d.isDeadline ? { due: d.date } : { planned: d.date }
}

export function parseRules(input: string, people: Person[], today = todayISO()): ParsedItem[] {
  return input
    .split(/\n+/)
    .flatMap((line) => parseLine(line, people, today))
}
