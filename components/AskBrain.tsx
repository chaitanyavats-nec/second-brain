'use client'

import { useState, useTransition } from 'react'
import { ask } from '@/app/actions'

export default function AskBrain({ initial = '' }: { initial?: string }) {
  const [q, setQ] = useState(initial)
  const [a, setA] = useState('')
  const [err, setErr] = useState('')
  const [pending, start] = useTransition()
  return (
    <div className="stack">
      <div className="row">
        <input type="text" value={q} onChange={(e) => { setQ(e.target.value); setErr('') }} placeholder="What does Meera like?" aria-label="Ask a question" />
        <button
          className="btn primary"
          disabled={pending}
          onClick={() => {
            if (!q.trim()) return setErr('Type a question first.')
            start(async () => setA(await ask(q)))
          }}
        >
          {pending ? '…' : 'Ask'}
        </button>
      </div>
      {err && <div className="error">{err}</div>}
      {a && <div className="card pad" style={{ whiteSpace: 'pre-wrap' }}>{a}</div>}
    </div>
  )
}
