'use client'

import { useEffect, useState, useTransition } from 'react'
import { togglePrep } from '@/app/actions'

export default function PrepCheck({ tripId, itemId, done, text }: { tripId: string; itemId: string; done: boolean; text: string }) {
  const [on, setOn] = useState(done)
  const [, start] = useTransition()
  useEffect(() => setOn(done), [done])
  return (
    <label className={`prep ${on ? 'done' : ''}`}>
      <input
        type="checkbox"
        checked={on}
        onChange={(e) => {
          const next = e.target.checked
          setOn(next)
          start(async () => {
            await togglePrep(tripId, itemId, next)
          })
        }}
      />
      <span className="grow">{text}</span>
    </label>
  )
}
