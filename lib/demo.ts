import { DB } from './types'
import { addDays, nowStamp, todayISO } from './dates'
import { newId } from './db'
import { applyItems } from './logic'

/** Fills an empty database with a few example records so every screen has something to show. */
export function loadDemo(db: DB) {
  const today = todayISO()
  applyItems(
    db,
    [
      { kind: 'person_note', personName: 'Riya', section: 'Food/Avoid', text: 'Coriander' },
      { kind: 'person_note', personName: 'Riya', section: 'Food/Loves', text: 'Matcha (lately)' },
      { kind: 'person_note', personName: 'Riya', section: 'Wishlist', text: 'Film camera' },
      { kind: 'person_note', personName: 'Riya', section: 'Likes', text: 'Slow cafés with books' },
      { kind: 'person_note', personName: 'Riya', section: 'Life right now', text: 'Started at a new design studio' },
      { kind: 'owe_update', personName: 'Riya', text: 'Tell her how the interview went' },
      { kind: 'person_note', personName: 'Arjun', section: 'Food/Loves', text: 'Filter coffee' },
      { kind: 'person_note', personName: 'Arjun', section: 'Interests', text: 'Trail running' },
      { kind: 'event', personName: 'Arjun', title: "Arjun's birthday", date: addDays(today, 9), leadDays: 7, giftIdea: 'Coffee grinder', yearly: true },
      { kind: 'contact_goal', personName: 'Mom', days: 7 },
      { kind: 'task', title: 'Send homepage v2 to client', area: 'work', due: today },
      { kind: 'task', title: "Review junior's icon set", area: 'work', planned: today },
      { kind: 'task', title: 'Pay electricity bill', area: 'personal', due: addDays(today, 1) },
      { kind: 'task', title: 'Final logo files', area: 'work', waitingOn: 'Client' },
      { kind: 'habit', name: 'Drink water', target: { kind: 'daily' } },
      { kind: 'habit', name: 'Gym', target: { kind: 'weekly', times: 3 } },
      { kind: 'habit', name: 'Guitar practice', target: { kind: 'days', days: [1, 3, 5] } },
      { kind: 'idea', text: 'Guitar fretboard trainer with spaced repetition' },
    ],
    today,
  )
  const mom = db.people.find((p) => p.name === 'Mom')
  if (mom) mom.lastTalked = addDays(today, -9)
  const icons: Record<string, string> = { 'Drink water': 'droplet', Gym: 'barbell', 'Guitar practice': 'music' }
  for (const h of db.habits) {
    h.icon = icons[h.name] || h.icon
    h.createdAt = addDays(today, -20) + 'T00:00:00.000Z'
    for (let i = 1; i <= 20; i++) {
      if (Math.random() < 0.7) db.habitLogs.push({ habitId: h.id, date: addDays(today, -i), status: 'done' })
    }
  }
  db.projects.push({
    id: newId('pr_'),
    name: 'Client website',
    area: 'work',
    lastStep: 'Finished homepage hero and nav',
    nextStep: 'Speakers section layout',
    updatedAt: nowStamp(),
  })
  db.calEvents.push({ id: 'demo-1', title: 'Client review call', start: `${today}T11:00:00`, allDay: false, calendar: 'Work' })
}
