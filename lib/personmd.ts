/*
 * Each person has one markdown file with a fixed skeleton.
 * AI (or the rule parser) only decides WHICH section a note belongs to and
 * shortens it to a bullet. This file does the actual insertion, so the rest of
 * the document is never rewritten by a model and nothing gets lost.
 */

export interface PersonMeta {
  name: string
  aliases?: string[]
  birthday?: string
}

export interface NoteCategory {
  key: string
  label: string
  group: 'Taste' | 'World' | 'Gifting' | 'Care'
}

// Chips shown in the quick-note sheet. `key` is the section path in the file.
export const NOTE_CATEGORIES: NoteCategory[] = [
  { key: 'Likes', label: 'Likes', group: 'Taste' },
  { key: 'Dislikes', label: 'Dislikes', group: 'Taste' },
  { key: 'Food/Loves', label: 'Food: loves', group: 'Taste' },
  { key: 'Food/Avoid', label: 'Food: avoid', group: 'Taste' },
  { key: 'Style and sizes', label: 'Style and sizes', group: 'Taste' },
  { key: 'Interests', label: 'Interests', group: 'World' },
  { key: 'Life right now', label: 'Life right now', group: 'World' },
  { key: 'Family and pets', label: 'Family and pets', group: 'World' },
  { key: 'Wishlist', label: 'Wishlist', group: 'Gifting' },
  { key: 'Experiences', label: 'Experiences', group: 'Gifting' },
  { key: 'Important dates', label: 'Important dates', group: 'Care' },
  { key: 'Topics to avoid', label: 'Topics to avoid', group: 'Care' },
  { key: 'How they like to talk', label: 'How they like to talk', group: 'Care' },
  { key: 'Notes', label: 'Other notes', group: 'Care' },
]

export const SECTION_KEYS = NOTE_CATEGORIES.map((c) => c.key)

// Canonical order of sections in the file
const ORDER = [
  'Quick read', 'Likes', 'Dislikes', 'Food/Loves', 'Food/Avoid', 'Style and sizes', 'Interests',
  'Life right now', 'Family and pets', 'Wishlist', 'Gifts given', 'Experiences', 'Important dates',
  'Topics to avoid', 'How they like to talk', 'Notes', 'History',
]

const POSITIVE = ['Likes', 'Food/Loves', 'Interests']
const NEGATIVE = ['Dislikes', 'Food/Avoid']

const GIFT_TABLE_HEAD = ['| Date | Occasion | Gift | Reaction |', '|---|---|---|---|']

interface Parsed {
  sections: Map<string, string[]>
  extraOrder: string[] // headings we don't know (hand-written), kept in place at the end
}

function parse(md: string): Parsed {
  const lines = md.replace(/\r\n/g, '\n').split('\n')
  let i = 0
  if (lines[0]?.trim() === '---') {
    i = 1
    while (i < lines.length && lines[i].trim() !== '---') i++
    i++
  }
  const sections = new Map<string, string[]>()
  const extraOrder: string[] = []
  let current: string | null = null
  let top: string | null = null
  for (; i < lines.length; i++) {
    const line = lines[i]
    const h2 = line.match(/^##\s+(.+?)\s*$/)
    const h3 = line.match(/^###\s+(.+?)\s*$/)
    if (/^#\s+/.test(line) && !current) continue // title line, regenerated
    if (h2) {
      top = h2[1].trim()
      current = top === 'Food' ? null : top
      if (current && !sections.has(current)) {
        sections.set(current, [])
        if (!ORDER.includes(current)) extraOrder.push(current)
      }
      continue
    }
    if (h3 && top === 'Food') {
      current = `Food/${h3[1].trim()}`
      if (!sections.has(current)) {
        sections.set(current, [])
        if (!ORDER.includes(current)) extraOrder.push(current)
      }
      continue
    }
    if (current) sections.get(current)!.push(line)
  }
  for (const [k, v] of sections) {
    while (v.length && !v[v.length - 1].trim()) v.pop()
    while (v.length && !v[0].trim()) v.shift()
    sections.set(k, v)
  }
  return { sections, extraOrder }
}

function frontmatter(meta: PersonMeta, today: string): string {
  const out = ['---', `name: ${meta.name}`]
  if (meta.aliases?.length) out.push(`aliases: [${meta.aliases.join(', ')}]`)
  if (meta.birthday) out.push(`birthday: ${meta.birthday}`)
  out.push(`updated: ${today}`, '---')
  return out.join('\n')
}

function serialize(p: Parsed, meta: PersonMeta, today: string): string {
  p.sections.set('Quick read', quickRead(p))
  const parts: string[] = [frontmatter(meta, today), '', `# ${meta.name}`]
  const has = (k: string) => (p.sections.get(k) || []).some((l) => l.trim())
  let foodDone = false
  for (const key of [...ORDER, ...p.extraOrder]) {
    if (key.startsWith('Food/')) {
      if (foodDone) continue
      const foodKeys = [...p.sections.keys()].filter((k) => k.startsWith('Food/'))
      const ordered = ['Food/Loves', 'Food/Avoid', ...foodKeys.filter((k) => k !== 'Food/Loves' && k !== 'Food/Avoid')]
      if (ordered.some(has)) {
        parts.push('', '## Food')
        for (const fk of ordered) if (has(fk)) parts.push(`### ${fk.slice(5)}`, ...p.sections.get(fk)!)
      }
      foodDone = true
      continue
    }
    if (!has(key)) continue
    parts.push('', `## ${key}`, ...p.sections.get(key)!)
  }
  return parts.join('\n') + '\n'
}

// ---------- bullets ----------

export function bulletText(line: string): string {
  return line
    .replace(/^\s*-\s*(\[[ xX]\]\s*)?/, '')
    .replace(/\s+·\s+(mentioned |gifted )?\d{4}-\d{2}(-\d{2})?\s*$/, '')
    .trim()
}

function bulletDate(line: string): string {
  const m = line.match(/(\d{4}-\d{2})(-\d{2})?\s*$/)
  return m ? m[1] : ''
}

function norm(s: string): string {
  return bulletText(s)
    .toLowerCase()
    .replace(/\(.*?\)/g, '')
    .replace(/\b(a|an|the|some|really|lately|very|new)\b/g, '')
    .replace(/[^a-z0-9]+/g, '')
}

function same(a: string, b: string): boolean {
  const x = norm(a), y = norm(b)
  if (!x || !y) return false
  if (x === y) return true
  return Math.min(x.length, y.length) >= 4 && (x.includes(y) || y.includes(x))
}

function isBullet(l: string) {
  return /^\s*-\s+/.test(l)
}

function cap(s: string) {
  const t = s.trim().replace(/[.;,]+$/, '')
  return t.charAt(0).toUpperCase() + t.slice(1)
}

// ---------- quick read ----------

function quickRead(p: Parsed): string[] {
  const bullets = (k: string) => (p.sections.get(k) || []).filter(isBullet)
  const recent = (keys: string[], n: number) =>
    keys
      .flatMap((k) => bullets(k))
      .sort((a, b) => bulletDate(b).localeCompare(bulletDate(a)))
      .slice(0, n)
      .map(bulletText)
  const out: string[] = []
  const loves = recent(POSITIVE, 4)
  if (loves.length) out.push(`- Loves: ${loves.join(', ')}`)
  const avoid = recent(NEGATIVE, 3)
  if (avoid.length) out.push(`- Avoid: ${avoid.join(', ')}`)
  const wish = bullets('Wishlist').find((l) => /\[ \]/.test(l))
  if (wish) out.push(`- Top wish: ${bulletText(wish)}`)
  const sizes = bullets('Style and sizes').map(bulletText).slice(0, 2)
  if (sizes.length) out.push(`- Style: ${sizes.join(' · ')}`)
  const life = recent(['Life right now'], 1)
  if (life.length) out.push(`- Lately: ${life[0]}`)
  const topics = recent(['Topics to avoid'], 2)
  if (topics.length) out.push(`- Don't bring up: ${topics.join(', ')}`)
  if (!out.length) out.push('- Nothing yet. Add a quick note.')
  return out
}

// ---------- public API ----------

export function initMd(meta: PersonMeta, today: string): string {
  return serialize({ sections: new Map(), extraOrder: [] }, meta, today)
}

/** Re-serialize after a manual edit or a name change: fixes order, front matter and quick read. */
export function normalizeMd(md: string, meta: PersonMeta, today: string): string {
  return serialize(parse(md), meta, today)
}

export type AddResult = 'added' | 'refreshed' | 'moved'

export function addNote(
  md: string,
  meta: PersonMeta,
  sectionKey: string,
  rawText: string,
  today: string,
): { md: string; result: AddResult } {
  const p = parse(md)
  const key = SECTION_KEYS.includes(sectionKey) ? sectionKey : 'Notes'
  const text = cap(rawText)
  const month = today.slice(0, 7)
  const lines = p.sections.get(key) || []
  let result: AddResult = 'added'

  // Contradiction: something liked is now disliked (or the reverse) → old line moves to History
  const opposite = NEGATIVE.includes(key) ? POSITIVE : POSITIVE.includes(key) ? NEGATIVE : []
  for (const ok of opposite) {
    const ol = p.sections.get(ok) || []
    const idx = ol.findIndex((l) => isBullet(l) && same(l, text))
    if (idx >= 0) {
      const [old] = ol.splice(idx, 1)
      const hist = p.sections.get('History') || []
      hist.push(`- ~~${bulletText(old)}~~ (was in ${ok.replace('/', ': ')}) → now in ${key.replace('/', ': ')} · ${today}`)
      p.sections.set('History', hist)
      result = 'moved'
    }
  }

  // Duplicate: refresh the date instead of adding a second line
  const dup = lines.findIndex((l) => isBullet(l) && same(l, text))
  if (dup >= 0) {
    const old = lines[dup]
    if (key === 'Wishlist') {
      const box = /\[[xX]\]/.test(old) ? '[x]' : '[ ]'
      lines[dup] = box === '[x]' ? old : `- [ ] ${bulletText(old)} · mentioned ${month}`
    } else {
      lines[dup] = `- ${bulletText(old)} · ${month}`
    }
    if (result !== 'moved') result = 'refreshed'
  } else if (key === 'Wishlist') {
    lines.push(`- [ ] ${text} · mentioned ${month}`)
  } else {
    lines.push(`- ${text} · ${month}`)
  }
  p.sections.set(key, lines)
  return { md: serialize(p, meta, today), result }
}

/** Tick a wishlist item (adding it if missing) and log it under Gifts given. */
export function markGifted(md: string, meta: PersonMeta, gift: string, occasion: string, today: string): string {
  const p = parse(md)
  const month = today.slice(0, 7)
  const wish = p.sections.get('Wishlist') || []
  const idx = wish.findIndex((l) => isBullet(l) && same(l, gift))
  if (idx >= 0) wish[idx] = `- [x] ${bulletText(wish[idx])} · gifted ${month}`
  p.sections.set('Wishlist', wish)
  let table = p.sections.get('Gifts given') || []
  if (!table.some((l) => l.startsWith('|'))) table = [...GIFT_TABLE_HEAD]
  table.push(`| ${month} | ${occasion.replace(/\|/g, '/')} | ${cap(gift).replace(/\|/g, '/')} | — |`)
  p.sections.set('Gifts given', table)
  return serialize(p, meta, today)
}

/** Lines from chosen sections, for the gift planner and search. */
export function sectionBullets(md: string, key: string): string[] {
  return (parse(md).sections.get(key) || []).filter(isBullet).map(bulletText)
}

export function unboughtWishes(md: string): string[] {
  return (parse(md).sections.get('Wishlist') || []).filter((l) => /\[ \]/.test(l)).map(bulletText)
}

export function giftsGiven(md: string): string[] {
  return (parse(md).sections.get('Gifts given') || [])
    .filter((l) => l.startsWith('|') && !/^\|\s*(Date|---)/.test(l))
    .map((l) => l.split('|')[3]?.trim() || '')
    .filter(Boolean)
}
