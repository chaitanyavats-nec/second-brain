'use client'

import { useState, useTransition } from 'react'
import { planGift } from '@/app/actions'

function render(md: string) {
  // Tiny markdown: bold, italics, list items and paragraphs. Text is escaped by React.
  return md.split(/\n{2,}|\n(?=[-*] )/).map((block, i) => {
    const isLi = /^[-*]\s/.test(block)
    const parts = block.replace(/^[-*]\s/, '').split(/(\*\*[^*]+\*\*|_[^_]+_)/g)
    const content = parts.map((p, j) =>
      p.startsWith('**') ? <b key={j}>{p.slice(2, -2)}</b> : p.startsWith('_') && p.endsWith('_') ? <i key={j}>{p.slice(1, -1)}</i> : p,
    )
    return isLi ? (
      <li key={i} style={{ marginLeft: 16 }}>
        {content}
      </li>
    ) : (
      <p key={i} style={{ margin: '6px 0' }}>
        {content}
      </p>
    )
  })
}

export default function GiftPlanner({ personId, defaultOccasion = '' }: { personId: string; defaultOccasion?: string }) {
  const [budget, setBudget] = useState('')
  const [occasion, setOccasion] = useState(defaultOccasion)
  const [out, setOut] = useState('')
  const [pending, start] = useTransition()
  return (
    <div className="stack">
      <div className="form-grid">
        <label className="field">
          Occasion
          <input type="text" value={occasion} onChange={(e) => setOccasion(e.target.value)} placeholder="Birthday" />
        </label>
        <label className="field">
          Budget
          <input type="text" value={budget} onChange={(e) => setBudget(e.target.value)} placeholder="₹2,000" />
        </label>
      </div>
      <button className="btn block" disabled={pending} onClick={() => start(async () => setOut(await planGift(personId, budget, occasion)))}>
        {pending ? 'Thinking…' : 'Suggest gifts'}
      </button>
      {out && <div className="card pad small">{render(out)}</div>}
    </div>
  )
}
