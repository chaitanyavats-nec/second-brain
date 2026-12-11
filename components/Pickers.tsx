'use client'

import { useEffect, useRef, useState, useTransition } from 'react'
import { createPortal } from 'react-dom'
import { createGroupInline, createPersonInline } from '@/app/actions'
import { toast } from '@/lib/toast'

export interface Option {
  id: string
  label: string
  trip?: boolean
}

/** Small modal sheet used by the pickers to create something without leaving the form. */
function CreateSheet({
  title,
  placeholder,
  withArea,
  onClose,
  onCreate,
}: {
  title: string
  placeholder: string
  withArea?: boolean
  onClose: () => void
  onCreate: (name: string, area: 'work' | 'personal', kind: 'group' | 'trip') => Promise<void>
}) {
  const [name, setName] = useState('')
  const [area, setArea] = useState<'work' | 'personal'>('personal')
  const [kind, setKind] = useState<'group' | 'trip'>('group')
  const [pending, start] = useTransition()
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    input.current?.focus()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  const submit = () => {
    if (!name.trim()) return
    start(async () => {
      await onCreate(name.trim(), area, kind)
      onClose()
    })
  }
  // Portal to body: the page creates its own stacking context, which would put the sheet under the nav.
  return createPortal(
    <div className="sheet-scrim" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="row">
          <b className="grow">{title}</b>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <i className="ti ti-x" aria-hidden="true" />
          </button>
        </div>
        <input
          ref={input}
          type="text"
          value={name}
          placeholder={placeholder}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            // Enter inside the sheet must not submit the form underneath.
            if (e.key === 'Enter') {
              e.preventDefault()
              submit()
            }
          }}
          aria-label="Name"
        />
        {withArea && (
          <div className="chips">
            {(['personal', 'work'] as const).map((a) => (
              <button key={a} type="button" className={`chip ${area === a ? 'on' : ''}`} onClick={() => setArea(a)}>
                {a === 'work' ? 'Work' : 'Personal'}
              </button>
            ))}
            {(['group', 'trip'] as const).map((k) => (
              <button key={k} type="button" className={`chip ${kind === k ? 'on' : ''}`} onClick={() => setKind(k)}>
                <i className={`ti ti-${k === 'trip' ? 'plane' : 'folder'}`} aria-hidden="true" /> {k === 'trip' ? 'Trip' : 'Group'}
              </button>
            ))}
          </div>
        )}
        <button type="button" className="btn primary block" onClick={submit} disabled={pending || !name.trim()}>
          {pending ? 'Adding…' : 'Add'}
        </button>
      </div>
    </div>,
    document.body,
  )
}

/** Pick any number of groups or trips, or make a new one on the spot. */
export function GroupPicker({ options, selected = [], name = 'projectIds' }: { options: Option[]; selected?: string[]; name?: string }) {
  const [opts, setOpts] = useState(options)
  const [sel, setSel] = useState<string[]>(selected)
  const [adding, setAdding] = useState(false)
  const toggle = (id: string) => setSel((xs) => (xs.includes(id) ? xs.filter((x) => x !== id) : [...xs, id]))
  return (
    <div className="picker">
      <input type="hidden" name="groupsField" value="1" />
      {sel.map((id) => (
        <input key={id} type="hidden" name={name} value={id} />
      ))}
      <div className="chips">
        {opts.map((o) => (
          <button key={o.id} type="button" className={`chip ${sel.includes(o.id) ? 'on' : ''}`} aria-pressed={sel.includes(o.id)} onClick={() => toggle(o.id)}>
            <i className={`ti ti-${o.trip ? 'plane' : sel.includes(o.id) ? 'check' : 'folder'}`} aria-hidden="true" /> {o.label}
          </button>
        ))}
        <button type="button" className="chip chip-add" onClick={() => setAdding(true)}>
          <i className="ti ti-plus" aria-hidden="true" /> New group
        </button>
      </div>
      {adding && (
        <CreateSheet
          title="New group or trip"
          placeholder="Shopping, Health, Goa trip"
          withArea
          onClose={() => setAdding(false)}
          onCreate={async (n, area, kind) => {
            const g = await createGroupInline(n, area, kind)
            if (!g) return
            setOpts((xs) => (xs.some((x) => x.id === g.id) ? xs : [...xs, { id: g.id, label: g.name, trip: kind === 'trip' }]))
            setSel((xs) => (xs.includes(g.id) ? xs : [...xs, g.id]))
            toast({ text: `Added ${g.name}` })
          }}
        />
      )}
    </div>
  )
}

/** Person dropdown with "Add someone…" that opens a popup instead of a dead end. */
export function PersonPicker({ options, defaultValue = '', name = 'personId', noneLabel = 'No one' }: { options: Option[]; defaultValue?: string; name?: string; noneLabel?: string }) {
  const [opts, setOpts] = useState(options)
  const [value, setValue] = useState(defaultValue)
  const [adding, setAdding] = useState(false)
  return (
    <>
      <select
        name={name}
        value={value}
        onChange={(e) => {
          if (e.target.value === '__new__') setAdding(true)
          else setValue(e.target.value)
        }}
      >
        <option value="">{noneLabel}</option>
        {opts.map((o) => (
          <option key={o.id} value={o.id}>
            {o.label}
          </option>
        ))}
        <option value="__new__">+ Add someone…</option>
      </select>
      {adding && (
        <CreateSheet
          title="Add someone"
          placeholder="Name"
          onClose={() => setAdding(false)}
          onCreate={async (n) => {
            const p = await createPersonInline(n)
            if (!p) return
            setOpts((xs) => (xs.some((x) => x.id === p.id) ? xs : [...xs, { id: p.id, label: p.name }].sort((a, b) => a.label.localeCompare(b.label))))
            setValue(p.id)
            toast({ text: `Added ${p.name}` })
          }}
        />
      )}
    </>
  )
}
