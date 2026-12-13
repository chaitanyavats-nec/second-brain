import { DB, Task, taskGroupIds } from './types'
import { relLabel, todayISO } from './dates'

/** One task as a checklist line, with the useful bits after it. */
export function taskLine(t: Task, today = todayISO()) {
  const box = t.status === 'done' ? '[x]' : '[ ]'
  const when = t.due ? `due ${relLabel(t.due, today)}` : t.planned ? relLabel(t.planned, today) : ''
  const extra = [when, t.time, t.waitingOn ? `waiting on ${t.waitingOn}` : ''].filter(Boolean).join(', ')
  return `- ${box} ${t.title}${extra ? ` (${extra})` : ''}`
}

export function tasksAsText(title: string, tasks: Task[], today = todayISO()) {
  return [title, '', ...tasks.map((t) => taskLine(t, today))].join('\n')
}

/** A group with its subgroups, each as its own block. */
export function groupAsText(db: DB, groupId: string, includeDone = false) {
  const g = db.projects.find((p) => p.id === groupId)
  if (!g) return ''
  const subs = db.projects.filter((p) => p.parentId === g.id && !p.archived)
  const pick = (id: string) => db.tasks.filter((t) => taskGroupIds(t).includes(id) && (includeDone || t.status !== 'done'))
  const blocks = [tasksAsText(g.name, pick(g.id))]
  for (const s of subs) blocks.push(tasksAsText(`${g.name} › ${s.name}`, pick(s.id)))
  return blocks.join('\n\n')
}
