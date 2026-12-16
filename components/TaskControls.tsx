'use client'

import { useEffect, useRef, useState, useTransition } from 'react'
import { useFormStatus } from 'react-dom'
import { setTaskDone, setTaskPinned } from '@/app/actions'
import { toast } from '@/lib/toast'
import { completeTask } from '@/lib/motion'

export function TaskCheck({ id, done, title }: { id: string; done: boolean; title: string }) {
  const [on, setOn] = useState(done)
  const [, start] = useTransition()
  const btn = useRef<HTMLButtonElement>(null)
  useEffect(() => setOn(done), [done])
  const save = (next: boolean) =>
    start(async () => {
      await setTaskDone(id, next)
    })
  return (
    <button
      ref={btn}
      type="button"
      className="icon-btn task-check"
      aria-label={on ? 'Mark not done' : 'Mark done'}
      onClick={async (e) => {
        e.preventDefault()
        e.stopPropagation()
        const next = !on
        setOn(next)
        if (next) {
          // Play the check-off, then save, so the list doesn't jump mid-animation.
          const row = (btn.current?.closest('.swipe-row') || btn.current?.closest('.item')) as HTMLElement | null
          if (row) await completeTask(row)
        }
        save(next)
        toast({
          text: next ? `Done: ${title}` : `Reopened: ${title}`,
          undo: () => {
            setOn(!next)
            save(!next)
          },
        })
      }}
    >
      <i className={`ti ti-${on ? 'square-check-filled' : 'square'} check ${on ? 'on' : ''}`} aria-hidden="true" />
    </button>
  )
}

export function TaskStar({ id, pinned }: { id: string; pinned: boolean }) {
  const [on, setOn] = useState(pinned)
  const [, start] = useTransition()
  useEffect(() => setOn(pinned), [pinned])
  return (
    <button
      type="button"
      className={`icon-btn star ${on ? 'on' : ''}`}
      aria-pressed={on}
      aria-label={on ? 'Remove from top 3' : 'Add to top 3'}
      onClick={(e) => {
        e.preventDefault()
        e.stopPropagation()
        const next = !on
        setOn(next)
        start(async () => {
          await setTaskPinned(id, next)
        })
        toast({ text: next ? 'Starred: shows in today’s top 3' : 'Unstarred' })
      }}
    >
      <i className={`ti ti-${on ? 'star-filled' : 'star'}`} aria-hidden="true" />
    </button>
  )
}

/** Submit button that shows Saving… then a short Saved confirmation. */
export function SaveButton({ children = 'Save', className = 'btn primary', savedText = 'Saved' }: { children?: React.ReactNode; className?: string; savedText?: string }) {
  const { pending } = useFormStatus()
  const [saved, setSaved] = useState(false)
  const was = useRef(false)
  useEffect(() => {
    if (was.current && !pending) {
      setSaved(true)
      toast({ text: savedText })
      const t = setTimeout(() => setSaved(false), 1600)
      return () => clearTimeout(t)
    }
    was.current = pending
  }, [pending, savedText])
  return (
    <button className={className} disabled={pending} aria-live="polite">
      {pending ? 'Saving…' : saved ? (
        <>
          <i className="ti ti-check" aria-hidden="true" /> {savedText}
        </>
      ) : (
        children
      )}
    </button>
  )
}

/** Date input with a clear button, since iOS date pickers can't be emptied. */
export function DateInput({ name, defaultValue = '', label }: { name: string; defaultValue?: string; label: string }) {
  const [v, setV] = useState(defaultValue)
  return (
    <span className="date-wrap">
      <input type="date" name={name} value={v} onChange={(e) => setV(e.target.value)} aria-label={label} />
      {v && (
        <button type="button" className="date-clear" onClick={() => setV('')} aria-label={`Clear ${label.toLowerCase()}`}>
          <i className="ti ti-x" aria-hidden="true" />
        </button>
      )}
    </span>
  )
}
