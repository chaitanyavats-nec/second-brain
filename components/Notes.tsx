'use client'

import { useRef, useState, useTransition } from 'react'

/*
 * Tiny note format, plain text underneath so it stays readable anywhere:
 *   ## Heading      - bullet      - [ ] to do / - [x] done      - ! avoid this
 */
const FORMATS = [
  { key: 'heading', label: 'Heading', icon: 'heading', prefix: '## ' },
  { key: 'bullet', label: 'Bullet', icon: 'list', prefix: '- ' },
  { key: 'check', label: 'Checklist', icon: 'list-check', prefix: '- [ ] ' },
  { key: 'avoid', label: 'Avoid', icon: 'ban', prefix: '- ! ' },
] as const

const PREFIX_RE = /^(## |- \[[ xX]\] |- ! |- )/

/** Textarea with a formatting bar. Buttons toggle the format on the selected lines. */
export function NoteEditor({ name, defaultValue = '', rows = 4, placeholder }: { name: string; defaultValue?: string; rows?: number; placeholder?: string }) {
  const ref = useRef<HTMLTextAreaElement>(null)
  const [value, setValue] = useState(defaultValue)

  const apply = (prefix: string) => {
    const el = ref.current
    if (!el) return
    const v = el.value
    const start = v.lastIndexOf('\n', el.selectionStart - 1) + 1
    let end = v.indexOf('\n', el.selectionEnd)
    if (end < 0) end = v.length
    const lines = v.slice(start, end).split('\n')
    const allHave = lines.every((l) => l.startsWith(prefix) || (prefix === '- [ ] ' && /^- \[[xX]\] /.test(l)))
    const next = lines.map((l) => (allHave ? l.replace(PREFIX_RE, '') : prefix + l.replace(PREFIX_RE, ''))).join('\n')
    const out = v.slice(0, start) + next + v.slice(end)
    setValue(out)
    requestAnimationFrame(() => {
      el.focus()
      el.setSelectionRange(start + next.length, start + next.length)
    })
  }

  return (
    <div className="note-editor">
      <div className="format-bar" role="toolbar" aria-label="Formatting">
        {FORMATS.map((f) => (
          <button key={f.key} type="button" className="fmt" onMouseDown={(e) => e.preventDefault()} onClick={() => apply(f.prefix)} aria-label={f.label} title={f.label}>
            <i className={`ti ti-${f.icon}`} aria-hidden="true" />
            <span>{f.label}</span>
          </button>
        ))}
      </div>
      <textarea
        ref={ref}
        name={name}
        value={value}
        rows={rows}
        placeholder={placeholder}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          // Enter on a list line continues the list; Enter on an empty list line ends it.
          if (e.key !== 'Enter' || e.shiftKey) return
          const el = e.currentTarget
          const v = el.value
          const ls = v.lastIndexOf('\n', el.selectionStart - 1) + 1
          const line = v.slice(ls, el.selectionStart)
          const m = line.match(/^(- \[[ xX]\] |- ! |- )/)
          if (!m) return
          e.preventDefault()
          const empty = line.trim() === m[1].trim()
          const insert = empty ? '' : '\n' + (m[1].startsWith('- [') ? '- [ ] ' : m[1])
          const out = empty ? v.slice(0, ls) + v.slice(el.selectionStart) : v.slice(0, el.selectionStart) + insert + v.slice(el.selectionEnd)
          const caret = empty ? ls : el.selectionStart + insert.length
          setValue(out)
          requestAnimationFrame(() => el.setSelectionRange(caret, caret))
        }}
      />
    </div>
  )
}

/** Renders the note format. Checklist boxes are tappable when onToggle is given. */
export function NoteView({ text, onToggleLine }: { text: string; onToggleLine?: (line: number, done: boolean) => Promise<void> }) {
  const [lines, setLines] = useState(text.split('\n'))
  const [, start] = useTransition()
  const out: React.ReactNode[] = []
  lines.forEach((raw, i) => {
    const l = raw.trimEnd()
    if (!l.trim()) return
    let m
    if ((m = l.match(/^#{1,3} (.*)/))) out.push(<h4 key={i} className="nv-h">{m[1]}</h4>)
    else if ((m = l.match(/^- \[([ xX])\] (.*)/))) {
      const done = m[1] !== ' '
      out.push(
        <label key={i} className={`nv-check ${done ? 'done' : ''}`}>
          <input
            type="checkbox"
            checked={done}
            disabled={!onToggleLine}
            onChange={(e) => {
              const next = e.target.checked
              setLines((ls) => ls.map((x, j) => (j === i ? x.replace(/^- \[[ xX]\]/, next ? '- [x]' : '- [ ]') : x)))
              if (onToggleLine) start(() => onToggleLine(i, next))
            }}
          />
          <span>{m[2]}</span>
        </label>,
      )
    } else if ((m = l.match(/^- ! (.*)/)))
      out.push(
        <div key={i} className="nv-avoid">
          <i className="ti ti-ban" aria-hidden="true" /> {m[1]}
        </div>,
      )
    else if ((m = l.match(/^[-*] (.*)/))) out.push(<div key={i} className="nv-bullet">{m[1]}</div>)
    else out.push(<p key={i} className="nv-p">{l}</p>)
  })
  return <div className="note-view">{out}</div>
}
