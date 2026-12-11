'use client'

import { useState } from 'react'
import type { EventStep } from '@/lib/types'

// Kept in sync with STEP_TEMPLATES in lib/logic.ts (client can't import server code that touches the db).
const TEMPLATES: Record<string, { label: string; steps: Omit<EventStep, 'id'>[] }> = {
  birthday: {
    label: 'Birthday',
    steps: [
      { title: 'Decide the gift', daysBefore: 14 },
      { title: 'Plan the wish or call', daysBefore: 1 },
      { title: 'Wish them', daysBefore: 0, time: '09:00' },
    ],
  },
  anniversary: {
    label: 'Anniversary',
    steps: [
      { title: 'Book dinner', daysBefore: 10 },
      { title: 'Wish them', daysBefore: 0, time: '09:00' },
    ],
  },
  other: { label: 'Simple', steps: [{ title: 'Get ready', daysBefore: 1, time: '19:00' }] },
}

type Row = { id: string; title: string; daysBefore: number; time: string }
let seq = 0
const tmpId = () => `new${Date.now().toString(36)}${seq++}`

function whenLabel(d: number) {
  if (d === 0) return 'on the day'
  if (d === 1) return 'the day before'
  if (d % 7 === 0) return `${d / 7} week${d > 7 ? 's' : ''} before`
  return `${d} days before`
}

/** Gift toggle plus the list of steps (each becomes its own task, with a reminder if it has a time). */
export default function EventFields({
  title = '',
  gift,
  leadDays = 7,
  steps,
}: {
  title?: string
  gift?: { idea: string } | null
  leadDays?: number
  steps?: EventStep[]
}) {
  const guess = /birthday|bday/i.test(title) ? 'birthday' : /anniversary/i.test(title) ? 'anniversary' : null
  const [hasGift, setHasGift] = useState(Boolean(gift) || (!steps && guess === 'birthday'))
  const [rows, setRows] = useState<Row[]>(
    (steps ?? (guess ? TEMPLATES[guess].steps.map((s) => ({ ...s, id: '' })) : [])).map((s) => ({
      id: s.id || tmpId(),
      title: s.title,
      daysBefore: s.daysBefore,
      time: s.time || '',
    })),
  )
  const set = (i: number, patch: Partial<Row>) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)))

  return (
    <div className="full stack">
      <label className="row small">
        <input type="checkbox" name="hasGift" checked={hasGift} onChange={(e) => setHasGift(e.target.checked)} /> This event has a gift
      </label>
      {/* Present but off tells the server to remove the gift */}
      {!hasGift && <input type="hidden" name="hasGift" value="off" />}
      {hasGift && (
        <div className="form-grid">
          <label className="field">
            Gift idea
            <input type="text" name="giftIdea" defaultValue={gift?.idea || ''} placeholder="Film camera" />
          </label>
          <label className="field">
            Order days before
            <input type="number" name="leadDays" defaultValue={leadDays} min={0} />
          </label>
        </div>
      )}

      <div className="steps">
        <div className="row">
          <span className="small muted grow">Steps, each one a task{rows.some((r) => r.time) ? ' (with a time, it also reminds you)' : ''}</span>
        </div>
        {rows.map((r, i) => (
          <div key={r.id} className="step-row">
            <input type="hidden" name="step_id" value={r.id.startsWith('new') ? '' : r.id} />
            <input type="text" name="step_title" value={r.title} onChange={(e) => set(i, { title: e.target.value })} placeholder="Book a table" aria-label="Step" />
            <div className="step-when">
              <input type="number" name="step_days" min={0} max={365} value={r.daysBefore} onChange={(e) => set(i, { daysBefore: Number(e.target.value) })} aria-label="Days before" />
              <span className="small muted">{whenLabel(r.daysBefore)}</span>
              <input type="time" name="step_time" value={r.time} onChange={(e) => set(i, { time: e.target.value })} aria-label="Reminder time" />
              <button type="button" className="icon-btn" onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))} aria-label={`Remove ${r.title || 'step'}`}>
                <i className="ti ti-x" aria-hidden="true" />
              </button>
            </div>
          </div>
        ))}
        {/* Makes an empty list reach the server as "no steps" rather than "unchanged" */}
        {rows.length === 0 && <input type="hidden" name="step_title" value="" />}
        <div className="chips">
          <button type="button" className="chip chip-add" onClick={() => setRows((rs) => [...rs, { id: tmpId(), title: '', daysBefore: 1, time: '' }])}>
            <i className="ti ti-plus" aria-hidden="true" /> Step
          </button>
          {Object.entries(TEMPLATES).map(([k, t]) => (
            <button
              key={k}
              type="button"
              className="chip"
              onClick={() => setRows(t.steps.map((s) => ({ id: tmpId(), title: s.title, daysBefore: s.daysBefore, time: s.time || '' })))}
            >
              Use {t.label.toLowerCase()} steps
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
