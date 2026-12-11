'use client'

import { useEffect, useRef, useState } from 'react'
import type { ToastMsg } from '@/lib/toast'

const SHOW_MS = 5000

export default function Toaster() {
  const [msg, setMsg] = useState<(ToastMsg & { key: number }) | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    const on = (e: Event) => {
      const detail = (e as CustomEvent<ToastMsg>).detail
      setMsg({ ...detail, key: Date.now() })
      if (timer.current) clearTimeout(timer.current)
      timer.current = setTimeout(() => setMsg(null), SHOW_MS)
    }
    window.addEventListener('app:toast', on)
    return () => window.removeEventListener('app:toast', on)
  }, [])

  if (!msg) return null
  return (
    <div className="snack" role="status" aria-live="polite" key={msg.key}>
      <span className="grow">{msg.text}</span>
      {msg.undo && (
        <button
          type="button"
          className="snack-undo"
          onClick={async () => {
            const u = msg.undo
            setMsg(null)
            await u?.()
          }}
        >
          Undo
        </button>
      )}
      <span className="snack-bar" style={{ animationDuration: `${SHOW_MS}ms` }} />
    </div>
  )
}
