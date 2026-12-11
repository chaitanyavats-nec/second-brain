// All dates are plain YYYY-MM-DD strings in the user's own time zone,
// so a server running in UTC still agrees with your phone about "today".

export const TZ = process.env.APP_TIMEZONE || process.env.NEXT_PUBLIC_APP_TIMEZONE || 'Asia/Kolkata'

export function todayISO(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)
}

export function nowHourMinute(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false }).format(now)
}

export function nowStamp(): string {
  return new Date().toISOString()
}

function toUTC(d: string): Date {
  const [y, m, day] = d.slice(0, 10).split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, day))
}

function fromUTC(d: Date): string {
  return d.toISOString().slice(0, 10)
}

export function addDays(d: string, n: number): string {
  const x = toUTC(d)
  x.setUTCDate(x.getUTCDate() + n)
  return fromUTC(x)
}

export function daysBetween(a: string, b: string): number {
  return Math.round((toUTC(b).getTime() - toUTC(a).getTime()) / 86400000)
}

export function weekday(d: string): number {
  return toUTC(d).getUTCDay()
}

export function startOfWeek(d: string): string {
  // Weeks start on Monday
  const wd = weekday(d)
  return addDays(d, wd === 0 ? -6 : 1 - wd)
}

export function monthKey(d: string): string {
  return d.slice(0, 7)
}

const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MO = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export function weekdayShort(d: string): string {
  return WD[weekday(d)]
}

export function prettyDate(d: string, withWeekday = true): string {
  const x = toUTC(d)
  const s = `${x.getUTCDate()} ${MO[x.getUTCMonth()]}`
  return withWeekday ? `${WD[x.getUTCDay()]}, ${s}` : s
}

/** Human label relative to today: "Today", "Tomorrow", "Thu", "14 Mar", "3d ago". */
export function relLabel(d: string, today = todayISO()): string {
  const n = daysBetween(today, d)
  if (n === 0) return 'Today'
  if (n === 1) return 'Tomorrow'
  if (n === -1) return 'Yesterday'
  if (n < 0) return `${-n}d ago`
  if (n < 7) return weekdayShort(d)
  return prettyDate(d, false)
}

/** Next date (>= today) on which a yearly event happens. */
export function nextOccurrence(date: string, yearly: boolean, today = todayISO()): string {
  if (!yearly) return date.slice(0, 10)
  const md = date.slice(-5) // MM-DD
  let y = Number(today.slice(0, 4))
  let cand = `${y}-${md}`
  if (md === '02-29' && !isLeap(y)) cand = `${y}-02-28`
  if (cand < today) {
    y += 1
    cand = `${y}-${md}`
    if (md === '02-29' && !isLeap(y)) cand = `${y}-02-28`
  }
  return cand
}

function isLeap(y: number) {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0
}

// ---------- Natural-language date parsing (used by quick add) ----------

const WEEKDAYS: Record<string, number> = {
  sun: 0, sunday: 0, mon: 1, monday: 1, tue: 2, tues: 2, tuesday: 2, wed: 3, wednesday: 3,
  thu: 4, thur: 4, thurs: 4, thursday: 4, fri: 5, friday: 5, sat: 6, saturday: 6,
}
const MONTHS: Record<string, number> = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4, may: 5, jun: 6, june: 6,
  jul: 7, july: 7, aug: 8, august: 8, sep: 9, sept: 9, september: 9, oct: 10, october: 10,
  nov: 11, november: 11, dec: 12, december: 12,
}

export interface FoundDate {
  date: string
  match: string
  isDeadline: boolean // "by Friday" vs "on Friday"
}

function pad(n: number) {
  return String(n).padStart(2, '0')
}

function futureDate(month: number, day: number, today: string): string {
  let y = Number(today.slice(0, 4))
  let cand = `${y}-${pad(month)}-${pad(day)}`
  if (cand < today) cand = `${y + 1}-${pad(month)}-${pad(day)}`
  return cand
}

/** Find the first date mentioned in free text. Returns null if none. */
export function findDate(text: string, today = todayISO()): FoundDate | null {
  const t = text.toLowerCase()
  const deadline = (idx: number) => /\b(by|before|due|until|till|deadline)\s*$/.test(t.slice(Math.max(0, idx - 12), idx))

  let m: RegExpMatchArray | null
  if ((m = t.match(/\b(\d{4})-(\d{2})-(\d{2})\b/)))
    return { date: m[0], match: m[0], isDeadline: deadline(m.index!) }
  if ((m = t.match(/\b(today|tonight)\b/))) return { date: today, match: m[0], isDeadline: deadline(m.index!) }
  if ((m = t.match(/\b(tomorrow|tmrw|tmr)\b/))) return { date: addDays(today, 1), match: m[0], isDeadline: deadline(m.index!) }
  if ((m = t.match(/\bday after tomorrow\b/))) return { date: addDays(today, 2), match: m[0], isDeadline: deadline(m.index!) }
  if ((m = t.match(/\bin (\d{1,3}) (day|days|week|weeks)\b/))) {
    const n = Number(m[1]) * (m[2].startsWith('week') ? 7 : 1)
    return { date: addDays(today, n), match: m[0], isDeadline: deadline(m.index!) }
  }
  if ((m = t.match(/\bnext week\b/))) return { date: addDays(startOfWeek(today), 7), match: m[0], isDeadline: deadline(m.index!) }
  if ((m = t.match(/\b(this )?weekend\b/))) {
    const wd = weekday(today)
    return { date: addDays(today, wd === 6 || wd === 0 ? 0 : 6 - wd), match: m[0], isDeadline: deadline(m.index!) }
  }
  // 14 mar / 14th march / march 14 / mar 14th
  const monthNames = Object.keys(MONTHS).join('|')
  if ((m = t.match(new RegExp(`\\b(\\d{1,2})(st|nd|rd|th)?\\s+(?:of\\s+)?(${monthNames})\\b`)))) {
    return { date: futureDate(MONTHS[m[3]], Number(m[1]), today), match: m[0], isDeadline: deadline(m.index!) }
  }
  if ((m = t.match(new RegExp(`\\b(${monthNames})\\s+(\\d{1,2})(st|nd|rd|th)?\\b`)))) {
    return { date: futureDate(MONTHS[m[1]], Number(m[2]), today), match: m[0], isDeadline: deadline(m.index!) }
  }
  // 14/3 (day/month, Indian format)
  if ((m = t.match(/\b(\d{1,2})\/(\d{1,2})\b/))) {
    const d = Number(m[1]), mo = Number(m[2])
    if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31)
      return { date: futureDate(mo, d, today), match: m[0], isDeadline: deadline(m.index!) }
  }
  // next friday / on fri / by friday
  if ((m = t.match(/\b(next\s+)?(sunday|monday|tuesday|wednesday|thursday|friday|saturday|sun|mon|tues|tue|wed|thurs|thur|thu|fri|sat)\b/))) {
    const target = WEEKDAYS[m[2]]
    let diff = (target - weekday(today) + 7) % 7
    if (diff === 0) diff = 7
    if (m[1]) diff = diff < 7 ? diff + 7 : diff
    return { date: addDays(today, diff), match: m[0], isDeadline: deadline(m.index!) }
  }
  // "the 14th" — day of this or next month
  if ((m = t.match(/\b(?:on\s+)?(?:the\s+)?(\d{1,2})(st|nd|rd|th)\b/))) {
    const d = Number(m[1])
    if (d >= 1 && d <= 31) {
      let y = Number(today.slice(0, 4)), mo = Number(today.slice(5, 7))
      let cand = `${y}-${pad(mo)}-${pad(d)}`
      if (cand < today) {
        mo += 1
        if (mo > 12) { mo = 1; y += 1 }
        cand = `${y}-${pad(mo)}-${pad(d)}`
      }
      return { date: cand, match: m[0], isDeadline: deadline(m.index!) }
    }
  }
  return null
}

export { WEEKDAYS }
