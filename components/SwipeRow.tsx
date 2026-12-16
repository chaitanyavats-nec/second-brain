'use client'

import { useEffect, useRef, useState } from 'react'
import { deleteTaskById, restoreTask } from '@/app/actions'
import { toast } from '@/lib/toast'
import { collapse, SPRING } from '@/lib/motion'

const OPEN = -84 // how far the row rests when the bin shows
const TRIGGER = -46 // past this on release, it opens

/**
 * Swipe a task left to reveal a red bin; tap the bin to delete.
 * Checking the box stays a separate action. The row springs back if you let go early.
 */
export default function SwipeRow({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  const wrap = useRef<HTMLDivElement>(null)
  const layer = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const g = useRef({ x0: 0, y0: 0, base: 0, dx: 0, lock: '' as '' | 'x' | 'y', down: false })

  const settle = (to: number) => {
    const el = layer.current
    if (!el) return
    el.style.transition = `transform 420ms ${SPRING}`
    el.style.transform = `translateX(${to}px)`
    setOpen(to !== 0)
  }

  useEffect(() => {
    if (!open) return
    const close = (e: Event) => {
      if (!wrap.current?.contains(e.target as Node)) settle(0)
    }
    document.addEventListener('touchstart', close, { passive: true })
    document.addEventListener('mousedown', close)
    return () => {
      document.removeEventListener('touchstart', close)
      document.removeEventListener('mousedown', close)
    }
  }, [open])

  useEffect(() => {
    const el = layer.current
    if (!el) return
    const start = (e: TouchEvent) => {
      const t = e.touches[0]
      g.current = { x0: t.clientX, y0: t.clientY, base: open ? OPEN : 0, dx: 0, lock: '', down: true }
      el.style.transition = 'none'
    }
    const move = (e: TouchEvent) => {
      const s = g.current
      if (!s.down) return
      const t = e.touches[0]
      const dx = t.clientX - s.x0
      const dy = t.clientY - s.y0
      if (!s.lock) {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return
        s.lock = Math.abs(dx) > Math.abs(dy) * 1.2 ? 'x' : 'y'
      }
      if (s.lock !== 'x') return
      e.preventDefault()
      let x = s.base + dx
      if (x > 0) x = x * 0.25 // resist pulling right
      if (x < OPEN) x = OPEN + (x - OPEN) * 0.35 // rubber band past the bin
      s.dx = x
      el.style.transform = `translateX(${x}px)`
    }
    const end = () => {
      const s = g.current
      if (!s.down) return
      s.down = false
      if (s.lock !== 'x') return
      settle(s.dx < TRIGGER ? OPEN : 0)
    }
    el.addEventListener('touchstart', start, { passive: true })
    el.addEventListener('touchmove', move, { passive: false })
    el.addEventListener('touchend', end)
    el.addEventListener('touchcancel', end)
    return () => {
      el.removeEventListener('touchstart', start)
      el.removeEventListener('touchmove', move)
      el.removeEventListener('touchend', end)
      el.removeEventListener('touchcancel', end)
    }
  }, [open])

  const remove = async () => {
    const w = wrap.current
    if (w) {
      layer.current?.animate([{ transform: `translateX(${OPEN}px)` }, { transform: 'translateX(-110%)' }], { duration: 260, easing: 'ease-in', fill: 'forwards' })
      await collapse(w, 240)
    }
    const removed = await deleteTaskById(id)
    if (removed) toast({ text: `Deleted: ${title}`, undo: () => restoreTask(removed) })
  }

  return (
    <div className={`swipe-row ${open ? 'open' : ''}`} ref={wrap} data-no-swipe>
      <button type="button" className="swipe-bin" onClick={remove} aria-label={`Delete ${title}`} tabIndex={open ? 0 : -1}>
        <i className="ti ti-trash" aria-hidden="true" />
      </button>
      <div className="swipe-layer" ref={layer}>
        {children}
      </div>
    </div>
  )
}
