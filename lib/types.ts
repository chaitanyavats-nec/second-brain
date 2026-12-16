export type Area = 'work' | 'personal'

export interface Person {
  id: string
  name: string
  aliases: string[]
  birthday?: string // YYYY-MM-DD or --MM-DD when the year is unknown
  phone?: string
  lastTalked?: string // YYYY-MM-DD
  oweUpdate?: { text: string; since: string } | null
  contactGoalDays?: number // e.g. 7 = reach out weekly
  email?: string
  lists?: string[] // e.g. Family, Work, Close friends
  links?: Link[]
  notesMd: string
  noteVersions: { at: string; md: string }[]
  createdAt: string
}

export interface Link {
  id: string
  label: string
  url: string
}

export interface EventStep {
  id: string
  title: string
  daysBefore: number // 0 = on the day
  time?: string // HH:MM; with a time the task becomes a reminder
}

export type GiftStage = 'idea' | 'ordered' | 'delivered' | 'given'

export interface PersonEvent {
  id: string
  personId?: string
  title: string
  date: string // YYYY-MM-DD (next or original occurrence)
  yearly: boolean
  leadDays: number // order the gift this many days before
  gift?: { idea: string; stage: GiftStage }
  steps?: EventStep[] // things to do before or on the day, each its own task
  createdAt: string
}

export type TaskStatus = 'todo' | 'waiting' | 'done'

export interface Task {
  id: string
  title: string
  area: Area
  status: TaskStatus
  due?: string // hard deadline, YYYY-MM-DD
  planned?: string // the day you intend to do it
  time?: string // HH:MM, optional
  pinned?: boolean // forced into today's top 3
  projectId?: string // first group, kept for older data
  projectIds?: string[] // every group the task is in
  eventId?: string // created from a step of this event
  stepKey?: string // eventId:stepId:occurrence date, so a step makes one task per occurrence
  personId?: string // who the task is about
  notes?: string
  link?: string // older single link, kept for existing data
  links?: string[]
  reminder?: boolean // shown with a bell; planned + time is when
  waitingOn?: string
  waitingSince?: string
  doneAt?: string
  createdAt: string
}

export interface Project {
  id: string
  name: string
  area: Area
  lastStep: string
  nextStep: string
  updatedAt: string
  archived?: boolean
  color?: string
  parentId?: string // set on a subgroup: the group it sits inside
  kind?: 'group' | 'trip'
  // trip fields
  destination?: string
  startDate?: string
  endDate?: string
  itinerary?: ItineraryItem[]
  checklist?: ChecklistItem[] // prerequisites: documents, bookings, packing
  notes?: string
}

export interface ItineraryItem {
  id: string
  date?: string
  time?: string
  text: string
  place?: string
}

export interface ChecklistItem {
  id: string
  text: string
  done: boolean
}

export type HabitTarget =
  | { kind: 'daily' }
  | { kind: 'weekly'; times: number }
  | { kind: 'days'; days: number[] } // 0 = Sunday … 6 = Saturday

export interface Habit {
  id: string
  name: string
  icon: string
  target: HabitTarget
  nudgeTime?: string // HH:MM
  groupId?: string // same groups as tasks
  goal?: number // times per day, e.g. 8 glasses; default 1
  unit?: string // "glasses", "pages"
  order?: number
  archived?: boolean
  createdAt: string
}

export interface HabitLog {
  habitId: string
  date: string
  status: 'done' | 'skip'
  count?: number // progress toward goal on that day
}

export interface CalEvent {
  id: string
  title: string
  start: string // ISO date-time or YYYY-MM-DD
  end?: string
  allDay: boolean
  calendar?: string
}

export type ParsedItem =
  | { kind: 'task'; title: string; area: Area; due?: string; planned?: string; waitingOn?: string }
  | { kind: 'person_note'; personName: string; section: string; text: string }
  | { kind: 'event'; title: string; date: string; personName?: string; leadDays: number; giftIdea?: string; yearly: boolean }
  | { kind: 'habit'; name: string; target: HabitTarget }
  | { kind: 'talked'; personName: string }
  | { kind: 'owe_update'; personName: string; text: string }
  | { kind: 'contact_goal'; personName: string; days: number }
  | { kind: 'idea'; text: string }

export interface Capture {
  id: string
  text: string
  source: 'shortcut' | 'app'
  status: 'inbox' | 'filed' | 'dismissed'
  parsed: ParsedItem[]
  createdAt: string
}

export interface Idea {
  id: string
  kind: 'idea' | 'note'
  text: string
  worthIt?: 'yes' | 'maybe' | 'no'
  createdAt: string
}

export interface MoodEntry {
  id: string
  date: string // YYYY-MM-DD
  time: string // HH:MM
  mood: 1 | 2 | 3 | 4 | 5 // 1 awful … 5 great
  energy?: 1 | 2 | 3 // low, okay, high
  feelings: string[] // anxious, calm, proud…
  triggers: string[] // work, sleep, family…
  text?: string
  createdAt: string
}

export interface Place {
  id: string
  name: string
  kind: 'restaurant' | 'cafe' | 'street' | 'bar' | 'bakery' | 'home' | 'other'
  area?: string // neighbourhood or city
  mapsUrl?: string
  createdAt: string
}

export interface FoodLog {
  id: string
  date: string
  dish: string
  placeId?: string
  rating?: 1 | 2 | 3 | 4 | 5
  again?: 'yes' | 'maybe' | 'no' // would order it again
  price?: number
  withIds?: string[] // people who were there
  notes?: string
  createdAt: string
}

export interface Profile {
  name?: string
  emoji?: string
  theme?: 'system' | 'light' | 'dark'
  weekStart?: 0 | 1
  homeSections?: string[] // hidden sections on Home
  moodTriggers?: string[] // extra triggers the owner added
}

export interface PushSub {
  endpoint: string
  keys: { p256dh: string; auth: string }
}

export interface DB {
  version: 1
  people: Person[]
  events: PersonEvent[]
  tasks: Task[]
  projects: Project[]
  habits: Habit[]
  habitLogs: HabitLog[]
  calEvents: CalEvent[]
  captures: Capture[]
  ideas: Idea[]
  reviews: string[] // dates a weekly review was completed
  pushSubs: PushSub[]
  moods: MoodEntry[]
  places: Place[]
  food: FoodLog[]
  profile: Profile
  settings: { lastSync?: string; sentNudges: string[] }
}

export function emptyDb(): DB {
  return {
    version: 1,
    people: [],
    events: [],
    tasks: [],
    projects: [],
    habits: [],
    habitLogs: [],
    calEvents: [],
    captures: [],
    ideas: [],
    reviews: [],
    pushSubs: [],
    moods: [],
    places: [],
    food: [],
    profile: {},
    settings: { sentNudges: [] },
  }
}

/** All links on a task, old single-link field included. */
export function taskLinks(t: Task): string[] {
  return [...new Set([...(t.links || []), ...(t.link ? [t.link] : [])])]
}

/** Every group a task belongs to. */
export function taskGroupIds(t: Task): string[] {
  return [...new Set([...(t.projectIds || []), ...(t.projectId ? [t.projectId] : [])])]
}

/** Stable shade index (0-5) for a group, so each group keeps its colour. */
export function shadeOf(id?: string): number {
  if (!id) return -1
  let h = 0
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0
  return h % 6
}
