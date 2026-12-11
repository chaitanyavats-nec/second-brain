'use client'

import { useState, useTransition } from 'react'
import { ParsedItem } from '@/lib/types'
import { NOTE_CATEGORIES } from '@/lib/personmd'
import { dismissCapture, previewCapture, saveItems } from '@/app/actions'

const KIND_LABEL: Record<ParsedItem['kind'], { label: string; tone: string; icon: string }> = {
  task: { label: 'Task', tone: 'accent', icon: 'checkbox' },
  person_note: { label: 'Note', tone: 'success', icon: 'user' },
  event: { label: 'Event', tone: 'warn', icon: 'gift' },
  habit: { label: 'Habit', tone: 'success', icon: 'repeat' },
  talked: { label: 'Talked', tone: 'neutral', icon: 'message-circle' },
  owe_update: { label: 'Owe update', tone: 'warn', icon: 'send' },
  contact_goal: { label: 'Reach out', tone: 'neutral', icon: 'phone' },
  idea: { label: 'Idea', tone: 'neutral', icon: 'bulb' },
}

function mainText(i: ParsedItem): string {
  switch (i.kind) {
    case 'task':
      return i.title
    case 'person_note':
    case 'idea':
      return i.text
    case 'event':
      return i.title
    case 'habit':
      return i.name
    case 'owe_update':
      return i.text
    default:
      return ''
  }
}

function withText(i: ParsedItem, v: string): ParsedItem {
  switch (i.kind) {
    case 'task':
      return { ...i, title: v }
    case 'person_note':
    case 'idea':
    case 'owe_update':
      return { ...i, text: v }
    case 'event':
      return { ...i, title: v }
    case 'habit':
      return { ...i, name: v }
    default:
      return i
  }
}

function detail(i: ParsedItem): string {
  switch (i.kind) {
    case 'task':
      return [i.area, i.due && `due ${i.due}`, i.planned && `on ${i.planned}`, i.waitingOn && `waiting on ${i.waitingOn}`].filter(Boolean).join(' · ')
    case 'person_note':
      return `${i.personName} → ${i.section.replace('/', ': ')}`
    case 'event':
      return [i.personName, i.date, i.yearly && 'yearly', i.giftIdea && `gift: ${i.giftIdea}`, `order ${i.leadDays}d before`].filter(Boolean).join(' · ')
    case 'habit':
      return i.target.kind === 'daily' ? 'Every day' : i.target.kind === 'weekly' ? `${i.target.times}× a week` : `On ${i.target.days.map((d) => 'SMTWTFS'[d]).join(' ')}`
    case 'talked':
      return `${i.personName} · marks last talked as today`
    case 'owe_update':
      return i.personName
    case 'contact_goal':
      return `${i.personName} · every ${i.days} days`
    case 'idea':
      return 'Parked in Brain'
  }
}

export default function QuickAdd({
  captureId,
  initialText = '',
  initialItems,
  autoFocus = false,
}: {
  captureId?: string
  initialText?: string
  initialItems?: ParsedItem[]
  autoFocus?: boolean
}) {
  const [text, setText] = useState(initialText)
  const [items, setItems] = useState<ParsedItem[] | null>(initialItems ?? null)
  const [by, setBy] = useState<'ai' | 'rules' | null>(null)
  const [saved, setSaved] = useState<string[] | null>(null)
  const [error, setError] = useState('')
  const [pending, start] = useTransition()

  const sort = () => {
    if (!text.trim()) {
      setError('Type something first.')
      return
    }
    setError('')
    setSaved(null)
    start(async () => {
      try {
        const r = await previewCapture(text)
        setItems(r.items)
        setBy(r.by)
      } catch (e) {
        setError((e as Error).message)
      }
    })
  }

  const save = () => {
    if (!items?.length) return
    start(async () => {
      const done = await saveItems(items, captureId, captureId ? undefined : text)
      setSaved(done)
      setItems(captureId ? items : null)
      if (!captureId) setText('')
    })
  }

  const update = (idx: number, next: ParsedItem) => setItems((xs) => xs && xs.map((x, i) => (i === idx ? next : x)))
  const remove = (idx: number) => setItems((xs) => xs && xs.filter((_, i) => i !== idx))

  if (captureId && saved) return <div className="toast">Filed {saved.length} item{saved.length === 1 ? '' : 's'}.</div>

  return (
    <div className="stack">
      {!captureId && (
        <>
          <textarea
            value={text}
            autoFocus={autoFocus}
            placeholder="Arjun's bday 14th, he likes filter coffee, order a grinder"
            onChange={(e) => {
              setText(e.target.value)
              setError('')
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) sort()
            }}
            rows={4}
          />
          {error && <div className="error">{error}</div>}
          <div className="row">
            <span className="small faint grow">Tip: use the mic on your keyboard to dictate.</span>
            <button className="btn primary" onClick={sort} disabled={pending}>
              {pending && !items ? 'Sorting…' : 'Sort it'}
            </button>
          </div>
        </>
      )}

      {captureId && <p style={{ margin: 0 }}>{initialText}</p>}

      {items && (
        <>
          {by && <p className="small muted" style={{ margin: '4px 2px 0' }}>{by === 'ai' ? 'Sorted by AI. Check it, then save.' : 'Sorted by rules. Check it, then save.'}</p>}
          <div className="list preview">
            {items.length === 0 && <div className="empty">Couldn&apos;t find anything to save. Try rewording.</div>}
            {items.map((it, idx) => {
              const k = KIND_LABEL[it.kind]
              const t = mainText(it)
              return (
                <div className="item" key={idx}>
                  <i className={`ti ti-${k.icon}`} aria-hidden="true" style={{ marginTop: 8, color: 'var(--muted)' }} />
                  <div className="grow stack" style={{ minWidth: 0 }}>
                    <div className="row">
                      <span className={`tag ${k.tone}`}>{k.label}</span>
                      <span className="small muted truncate">{detail(it)}</span>
                    </div>
                    {t !== '' && <input type="text" value={t} onChange={(e) => update(idx, withText(it, e.target.value))} aria-label="Edit text" />}
                    {it.kind === 'person_note' && (
                      <select value={it.section} onChange={(e) => update(idx, { ...it, section: e.target.value })} aria-label="Section">
                        {NOTE_CATEGORIES.map((c) => (
                          <option key={c.key} value={c.key}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                    )}
                    {it.kind === 'task' && (
                      <div className="chips">
                        {(['personal', 'work'] as const).map((a) => (
                          <button key={a} type="button" className={`chip ${it.area === a ? 'on' : ''}`} onClick={() => update(idx, { ...it, area: a })}>
                            {a === 'work' ? 'Work' : 'Personal'}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  <button className="icon-btn" onClick={() => remove(idx)} aria-label="Remove">
                    <i className="ti ti-x" aria-hidden="true" />
                  </button>
                </div>
              )
            })}
          </div>
          <div className="row">
            {captureId && (
              <button className="btn" onClick={() => start(() => dismissCapture(captureId))} disabled={pending}>
                Dismiss
              </button>
            )}
            <button className="btn primary grow" onClick={save} disabled={pending || !items.length}>
              {pending ? 'Saving…' : `Save ${items.length} item${items.length === 1 ? '' : 's'}`}
            </button>
          </div>
        </>
      )}

      {saved && !captureId && (
        <div className="toast">
          Saved:
          <ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>
            {saved.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
