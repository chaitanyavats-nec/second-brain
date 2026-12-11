import Link from 'next/link'
import { Habit, Task } from '@/lib/types'
import { relLabel, todayISO, daysBetween } from '@/lib/dates'
import { pinTask, planTask, toggleHabit, toggleTask } from '@/app/actions'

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

export function TaskRow({ task, showPlan = false, today = todayISO() }: { task: Task; showPlan?: boolean; today?: string }) {
  const done = task.status === 'done'
  const when = task.due || task.planned
  const overdue = !done && when && when < today
  return (
    <div className={`item bar ${task.area} ${done ? 'done' : ''}`}>
      <form action={toggleTask}>
        <input type="hidden" name="id" value={task.id} />
        <button className="icon-btn" aria-label={done ? 'Mark not done' : 'Mark done'}>
          <Icon name={done ? 'square-check' : 'square'} className={`check ${done ? 'on' : ''}`} />
        </button>
      </form>
      <div className="title">
        <div className="truncate">
          {task.reminder && <Icon name="bell" className="faint" />} {task.title}
        </div>
        {task.notes && <div className="small faint truncate">{task.notes}</div>}
        {(task.waitingOn || task.time || task.link) && (
          <div className="small muted task-meta">
            {task.time && <span>{task.time} </span>}
            {task.link && (
              <a href={task.link} target="_blank" rel="noreferrer">
                <Icon name="link" /> {task.link.replace(/^https?:\/\/(www\.)?/, '').slice(0, 28)}
              </a>
            )}
            {task.waitingOn && (
              <span>
                Waiting on {task.waitingOn}
                {task.waitingSince ? ` · ${daysBetween(task.waitingSince, today)}d` : ''}
              </span>
            )}
          </div>
        )}
      </div>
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
      {!done && (
        <form action={pinTask}>
          <input type="hidden" name="id" value={task.id} />
          <button className={`icon-btn ${task.pinned ? 'on' : ''}`} aria-label={task.pinned ? 'Unpin from top 3' : 'Pin to top 3'}>
            <Icon name="star" />
          </button>
        </form>
      )}
    </div>
  )
}

export function HabitButton({
  habit,
  done,
  atRisk,
  label,
  date = todayISO(),
}: {
  habit: Habit
  done: boolean
  atRisk?: boolean
  label?: string
  date?: string
}) {
  return (
    <form action={toggleHabit} className="habit">
      <input type="hidden" name="id" value={habit.id} />
      <input type="hidden" name="date" value={date} />
      <button className={done ? 'done' : atRisk ? 'risk' : ''} aria-label={`${habit.name}: ${done ? 'done' : 'not done'}`}>
        <Icon name={done ? 'check' : habit.icon} />
      </button>
      <span className="name">{label || habit.name}</span>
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

export function SectionTitle({ children, href, count }: { children: React.ReactNode; href?: string; count?: React.ReactNode }) {
  return (
    <h2>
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
