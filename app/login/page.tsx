'use client'

import { useActionState } from 'react'
import { login } from '../actions'

export default function LoginPage() {
  const [state, action, pending] = useActionState(login, {})
  return (
    <main className="page" style={{ paddingTop: '20vh' }}>
      <h1>Second Brain</h1>
      <p className="sub">Enter your password to continue.</p>
      <form action={action} className="stack" style={{ marginTop: 16 }}>
        <input type="password" name="password" autoFocus required aria-label="Password" autoComplete="current-password" />
        {state?.error && <div className="error">{state.error}</div>}
        <button className="btn primary block" disabled={pending}>
          {pending ? 'Checking…' : 'Unlock'}
        </button>
      </form>
    </main>
  )
}
