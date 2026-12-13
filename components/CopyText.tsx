'use client'

import { useState } from 'react'
import { toast } from '@/lib/toast'

/** Copies a list as plain text, for pasting into WhatsApp, Notes or email. */
export default function CopyText({ text, label = 'Copy', className = 'count copy-btn' }: { text: string; label?: string; className?: string }) {
  const [done, setDone] = useState(false)
  return (
    <button
      type="button"
      className={className}
      onClick={async (e) => {
        e.preventDefault()
        e.stopPropagation()
        try {
          await navigator.clipboard.writeText(text)
        } catch {
          // Older iOS: fall back to a hidden textarea
          const ta = document.createElement('textarea')
          ta.value = text
          ta.style.position = 'fixed'
          ta.style.opacity = '0'
          document.body.appendChild(ta)
          ta.select()
          document.execCommand('copy')
          ta.remove()
        }
        setDone(true)
        toast({ text: 'Copied as text' })
        setTimeout(() => setDone(false), 1500)
      }}
      aria-label={`${label} as text`}
    >
      <i className={`ti ti-${done ? 'check' : 'copy'}`} aria-hidden="true" /> {done ? 'Copied' : label}
    </button>
  )
}
