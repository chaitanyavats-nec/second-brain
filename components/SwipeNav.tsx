'use client'

import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useEffect } from 'react'
import { EASE_OUT, reduced } from '@/lib/motion'

// Left/right swipe order: main tabs, with Plan's sub-tabs in between.
const ORDER = ['/', '/people', '/plan', '/plan?view=tasks', '/plan?view=habits', '/brain']

const COMMIT = 0.28 // share of screen width past which a release changes tab
const FLICK = 0.45 // px per ms; a quick flick changes tab even if short
const EDGE = 20 // leave the screen edges to iOS back/forward gestures

// Don't hijack swipes inside things that scroll sideways, take text, or swipe themselves.
const SKIP = 'input, textarea, select, .chips.scroll, .habits, .fan, .fan-scrim, .format-bar, .sheet-scrim, .drawer-scrim, [data-no-swipe]'
const FLAG = 'sb-swipe-in'

function currentKey(path: string, view: string | null) {
  if (path === '/plan') return view === 'tasks' || view === 'habits' ? `/plan?view=${view}` : '/plan'
  if (path.startsWith('/people')) return path === '/people' ? '/people' : null // a person's page: no swipe
  return ORDER.includes(path) ? path : null
}

const page = () => document.querySelector('main.page') as HTMLElement | null

export default function SwipeNav() {
  const path = usePathname()
  const params = useSearchParams()
  const router = useRouter()
  const view = params.get('view')

  // The new page slides in from the side the finger was moving towards.
  useEffect(() => {
    const dir = sessionStorage.getItem(FLAG)
    if (!dir) return
    sessionStorage.removeItem(FLAG)
    const el = page()
    if (!el || reduced()) return
    el.style.transition = ''
    el.style.transform = ''
    el.style.opacity = ''
    const from = dir === 'next' ? 36 : -36
    el.animate([{ transform: `translateX(${from}%)`, opacity: 0 }, { transform: 'translateX(0)', opacity: 1 }], { duration: 340, easing: EASE_OUT })
  }, [path, view])

  useEffect(() => {
    const key = currentKey(path, view)
    if (!key) return
    const idx = ORDER.indexOf(key)
    const prev = ORDER[idx - 1]
    const next = ORDER[idx + 1]
    if (prev) router.prefetch(prev)
    if (next) router.prefetch(next)

    let sx = 0
    let sy = 0
    let t0 = 0
    let dx = 0
    let lock: '' | 'x' | 'y' = ''
    let active = false

    const start = (e: TouchEvent) => {
      const t = e.touches[0]
      active =
        e.touches.length === 1 &&
        t.clientX > EDGE &&
        t.clientX < window.innerWidth - EDGE &&
        !(e.target as Element | null)?.closest(SKIP) &&
        !document.querySelector('.fan.open')
      sx = t.clientX
      sy = t.clientY
      t0 = performance.now()
      dx = 0
      lock = ''
    }
    const move = (e: TouchEvent) => {
      if (!active) return
      const t = e.touches[0]
      const mx = t.clientX - sx
      const my = t.clientY - sy
      if (!lock) {
        if (Math.abs(mx) < 10 && Math.abs(my) < 10) return
        lock = Math.abs(mx) > Math.abs(my) * 1.3 ? 'x' : 'y'
        if (lock === 'y') {
          active = false
          return
        }
      }
      e.preventDefault()
      const el = page()
      if (!el) return
      // Rubber band when there's no tab that way.
      const blocked = (mx < 0 && !next) || (mx > 0 && !prev)
      dx = blocked ? mx * 0.2 : mx
      el.style.transition = 'none'
      el.style.transform = `translateX(${dx}px)`
      el.style.opacity = String(1 - Math.min(0.5, Math.abs(dx) / window.innerWidth))
    }
    const end = () => {
      if (!active || lock !== 'x') return
      active = false
      const el = page()
      if (!el) return
      const w = window.innerWidth
      const speed = Math.abs(dx) / Math.max(1, performance.now() - t0)
      const target = dx < 0 ? next : prev
      const go = target && (Math.abs(dx) > w * COMMIT || (speed > FLICK && Math.abs(dx) > 40))
      if (!go) {
        el.style.transition = 'transform 420ms cubic-bezier(0.34, 1.56, 0.64, 1), opacity 300ms ease-out'
        el.style.transform = 'translateX(0)'
        el.style.opacity = '1'
        return
      }
      el.style.transition = 'transform 200ms cubic-bezier(0.5, 0, 0.75, 0), opacity 200ms ease-in'
      el.style.transform = `translateX(${dx < 0 ? -w : w}px)`
      el.style.opacity = '0'
      sessionStorage.setItem(FLAG, dx < 0 ? 'next' : 'prev')
      setTimeout(() => router.push(target!), 170)
    }
    window.addEventListener('touchstart', start, { passive: true })
    window.addEventListener('touchmove', move, { passive: false })
    window.addEventListener('touchend', end, { passive: true })
    window.addEventListener('touchcancel', end, { passive: true })
    return () => {
      window.removeEventListener('touchstart', start)
      window.removeEventListener('touchmove', move)
      window.removeEventListener('touchend', end)
      window.removeEventListener('touchcancel', end)
    }
  }, [path, view, router])

  return null
}
