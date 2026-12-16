'use client'

import { useRef } from 'react'
import { celebrate } from '@/lib/motion'

/** Habit button that throws a surprise celebration when the tap finishes the day. */
export default function HabitTap({ className, label, completes, children }: { className: string; label: string; completes: boolean; children: React.ReactNode }) {
  const ref = useRef<HTMLButtonElement>(null)
  return (
    <button
      ref={ref}
      className={className}
      aria-label={label}
      onClick={() => {
        const el = ref.current
        if (!el) return
        if (completes) celebrate(el)
        else el.animate([{ transform: 'scale(1)' }, { transform: 'scale(0.86)' }, { transform: 'scale(1)' }], { duration: 220, easing: 'ease-out' })
      }}
    >
      {children}
    </button>
  )
}
