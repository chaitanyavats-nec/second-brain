import Link from 'next/link'
import { Habit, Task, shadeOf, taskGroupIds, taskLinks } from '@/lib/types'
import { TaskCheck, TaskStar } from './TaskControls'
import { TaskOpen } from './TaskEditor'
import SwipeRow from './SwipeRow'
import HabitTap from './HabitTap'
import { notePreview } from '@/lib/notes'
import { relLabel, todayISO, daysBetween } from '@/lib/dates'
import { planTask, toggleHabit } from '@/app/actions'

export function Icon({ name, className = '' }: { name: string; className?: string }) {
  return <i className={`ti ti-${name} ${className}`} aria-hidden="true" />
}

export function initials(name: string) {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('')
}

export function TaskRow({ task, showPlan = false, today = todayISO(), who }: { task: Task; showPlan?: boolean; today?: string; who?: string }) {
  const done = task.status === 'done'
  const when = task.due || task.planned
  const overdue = !done && when && when < today
  const links = taskLinks(task)
  const shade = shadeOf(taskGroupIds(task)[0])
  return (
    <SwipeRow id={task.id} title={task.title}>
    <div className={`item bar ${task.area}${shade >= 0 ? ` g${shade}` : ''} ${done ? 'done' : ''}`}>
      <TaskCheck id={task.id} done={done} title={task.title} />
      <TaskOpen id={task.id}>
        <div className="truncate">
          {task.reminder && <Icon name="bell" className="faint" />} {task.title}
        </div>
        {task.notes && <div className="small faint truncate">{notePreview(task.notes)}</div>}
        {(task.waitingOn || task.time || links.length > 0 || who) && (
          <div className="small muted task-meta">
            {who && <span className="who">for {who}</span>}
            {task.time && <span>{task.time} </span>}
            {links.map((l) => (
              <a key={l} href={l} target="_blank" rel="noreferrer">
                <Icon name="link" /> {l.replace(/^https?:\/\/(www\.)?/, '').slice(0, 24)}
              </a>
            ))}
            {task.waitingOn && (
              <span>
                Waiting on {task.waitingOn}
                {task.waitingSince ? ` · ${daysBetween(task.waitingSince, today)}d` : ''}
              </span>
            )}
          </div>
        )}
      </TaskOpen>
      {when && (
        <span className={`tag ${overdue ? 'danger' : task.due ? 'warn' : 'neutral'}`}>
          {task.due && !overdue ? 'Due ' : ''}
          {relLabel(when, today)}
        </span>
      )}
      {showPlan && !done && task.planned !== today && (
        <form action={planTask}>
          <input type="hidden" name="id" value={task.id} />
          <input type="hidden" name="date" value={today} />
          <button className="icon-btn" aria-label="Do it today">
            <Icon name="sun" />
          </button>
        </form>
      )}
      {!done && <TaskStar id={task.id} pinned={Boolean(task.pinned)} />}
    </div>
    </SwipeRow>
  )
}

export function HabitButton({
  habit,
  done,
  atRisk,
  label,
  count = 0,
  bare = false,
  date = todayISO(),
}: {
  habit: Habit
  done: boolean
  atRisk?: boolean
  label?: string
  count?: number
  bare?: boolean
  date?: string
}) {
  const goal = Math.max(1, habit.goal || 1)
  const pct = done ? 1 : Math.min(1, count / goal)
  const C = 2 * Math.PI * 20
  return (
    <form action={toggleHabit} className="habit" style={bare ? { width: 'auto' } : undefined}>
      <input type="hidden" name="id" value={habit.id} />
      <input type="hidden" name="date" value={date} />
      <HabitTap
        completes={!done && count + 1 >= goal}
        className={`${done ? 'done' : atRisk ? 'risk' : ''} ${goal > 1 ? 'counted' : ''}`}
        label={`${habit.name}: ${goal > 1 ? `${count} of ${goal}` : done ? 'done' : 'not done'}`}
      >
        {goal > 1 && !done && (
          <svg viewBox="0 0 44 44" aria-hidden="true">
            <circle cx="22" cy="22" r="20" fill="none" stroke="currentColor" strokeWidth="2.5" strokeDasharray={`${C * pct} ${C}`} transform="rotate(-90 22 22)" strokeLinecap="round" />
          </svg>
        )}
        {goal > 1 && !done && count > 0 ? <b className="habit-count">{count}</b> : <Icon name={done ? 'check' : habit.icon} />}
      </HabitTap>
      {!bare && <span className="name">{label || habit.name}</span>}
    </form>
  )
}

export function Ring({ value, max }: { value: number; max: number }) {
  const r = 14
  const c = 2 * Math.PI * r
  const pct = Math.max(0, Math.min(1, max ? value / max : 0))
  return (
    <svg className="ring" viewBox="0 0 34 34" aria-hidden="true">
      <circle cx="17" cy="17" r={r} fill="none" stroke="var(--chip)" strokeWidth="4" />
      <circle
        cx="17"
        cy="17"
        r={r}
        fill="none"
        stroke={pct >= 1 ? 'var(--success)' : 'var(--warn)'}
        strokeWidth="4"
        strokeDasharray={`${c * pct} ${c}`}
        strokeLinecap="round"
        transform="rotate(-90 17 17)"
      />
    </svg>
  )
}

export function SectionTitle({ children, href, count, hue }: { children: React.ReactNode; href?: string; count?: React.ReactNode; hue?: string }) {
  return (
    <h2 className={hue ? `hue-${hue}` : undefined}>
      {children}
      {count !== undefined && <span className="count">{count}</span>}
      {href && (
        <Link href={href} className={count === undefined ? 'count' : ''} aria-label="See all">
          <Icon name="chevron-right" />
        </Link>
      )}
    </h2>
  )
}
