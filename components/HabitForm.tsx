'use client'

import { useState } from 'react'
import { saveHabit } from '@/app/actions'
import type { Habit } from '@/lib/types'
import type { Option } from './Pickers'
import { SaveButton } from './TaskControls'

const ICONS = ['circle-check', 'droplet', 'barbell', 'run', 'walk', 'bike', 'book', 'music', 'leaf', 'salad', 'apple', 'moon', 'bed', 'sun', 'language', 'pencil', 'heart', 'pill', 'brain', 'device-mobile-off', 'coffee-off', 'tooth', 'yoga', 'meditation']
const DOW = [
  [1, 'M'],
  [2, 'T'],
  [3, 'W'],
  [4, 'T'],
  [5, 'F'],
  [6, 'S'],
  [0, 'S'],
] as const

type Kind = 'daily' | 'days' | 'weekly'

/**
 * One schedule question, answered one way: every day, on chosen days, or
 * a number of times a week on any days. Only the matching control shows.
 */
export default function HabitForm({ h, groups, defaultGroup, back }: { h?: Habit; groups: Option[]; defaultGroup?: string; back?: string }) {
  const [kind, setKind] = useState<Kind>(h?.target.kind === 'days' ? 'days' : h?.target.kind === 'weekly' ? 'weekly' : 'daily')
  const [days, setDays] = useState<number[]>(h?.target.kind === 'days' ? h.target.days : [1, 2, 3, 4, 5])
  const [times, setTimes] = useState(h?.target.kind === 'weekly' ? h.target.times : 3)
  const [icon, setIcon] = useState(h?.icon || 'circle-check')
  const [goal, setGoal] = useState(h?.goal || 1)
  const [group, setGroup] = useState(h?.groupId || defaultGroup || '')
  const toggleDay = (d: number) => setDays((xs) => (xs.includes(d) ? xs.filter((x) => x !== d) : [...xs, d]))

  return (
    <form action={saveHabit} className="form-grid habit-form">
      {h && <input type="hidden" name="id" value={h.id} />}
      {back && <input type="hidden" name="back" value={back} />}
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="icon" value={icon} />
      <input type="hidden" name="groupField" value="1" />
      <label className="field full">
        Habit
        <input type="text" name="name" defaultValue={h?.name || ''} required placeholder="Drink water" />
      </label>

      <div className="field full">
        When
        <div className="seg" role="radiogroup" aria-label="When">
          {(
            [
              ['daily', 'Every day'],
              ['days', 'Some days'],
              ['weekly', 'Times a week'],
            ] as const
          ).map(([k, label]) => (
            <button key={k} type="button" role="radio" aria-checked={kind === k} className={kind === k ? 'on' : ''} onClick={() => setKind(k)}>
              {label}
            </button>
          ))}
        </div>
        {kind === 'days' && (
          <div className="dow" role="group" aria-label="Days">
            {DOW.map(([d, l]) => (
              <label key={d} className={days.includes(d) ? 'on' : ''}>
                <input type="checkbox" name="days" value={d} checked={days.includes(d)} onChange={() => toggleDay(d)} />
                {l}
              </label>
            ))}
          </div>
        )}
        {kind === 'weekly' && (
          <div className="stepper">
            <button type="button" onClick={() => setTimes((n) => Math.max(1, n - 1))} aria-label="Fewer">
              <i className="ti ti-minus" aria-hidden="true" />
            </button>
            <b>{times}</b>
            <input type="hidden" name="times" value={times} />
            <button type="button" onClick={() => setTimes((n) => Math.min(6, n + 1))} aria-label="More">
              <i className="ti ti-plus" aria-hidden="true" />
            </button>
            <span className="small muted">times a week, on any days</span>
          </div>
        )}
      </div>

      <div className="field full">
        Each time
        <div className="stepper">
          <button type="button" onClick={() => setGoal((n) => Math.max(1, n - 1))} aria-label="Less">
            <i className="ti ti-minus" aria-hidden="true" />
          </button>
          <b>{goal}</b>
          <input type="hidden" name="goal" value={goal} />
          <button type="button" onClick={() => setGoal((n) => Math.min(99, n + 1))} aria-label="More">
            <i className="ti ti-plus" aria-hidden="true" />
          </button>
          {goal > 1 ? (
            <input type="text" name="unit" defaultValue={h?.unit || ''} placeholder="glasses, pages" aria-label="Unit" className="grow" />
          ) : (
            <span className="small muted">once is enough. Raise it to count, like 8 glasses.</span>
          )}
        </div>
      </div>

      <label className="field">
        Group
        <select name="groupId" value={group} onChange={(e) => setGroup(e.target.value)}>
          <option value="">No group</option>
          {groups.map((g) => (
            <option key={g.id} value={g.id}>
              {g.label}
            </option>
          ))}
          <option value="__new__">+ New group…</option>
        </select>
      </label>
      <label className="field">
        Remind me at
        <input type="time" name="nudgeTime" defaultValue={h?.nudgeTime || ''} />
      </label>
      {group === '__new__' && (
        <label className="field full">
          New group name
          <input type="text" name="newGroup" required placeholder="Morning routine" autoFocus />
        </label>
      )}

      <div className="field full">
        Icon
        <div className="icon-grid" role="radiogroup" aria-label="Icon">
          {ICONS.map((i) => (
            <button key={i} type="button" role="radio" aria-checked={icon === i} aria-label={i.replace(/-/g, ' ')} className={icon === i ? 'on' : ''} onClick={() => setIcon(i)}>
              <i className={`ti ti-${i}`} aria-hidden="true" />
            </button>
          ))}
        </div>
      </div>
      <SaveButton className="btn primary full" savedText={h ? 'Habit saved' : 'Habit added'}>
        {h ? 'Save habit' : 'Add habit'}
      </SaveButton>
    </form>
  )
}
