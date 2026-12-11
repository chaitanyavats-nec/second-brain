'use client'

import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useEffect } from 'react'

// Left/right swipe order: main tabs, with Plan's sub-tabs in between.
const ORDER = ['/', '/people', '/plan', '/plan?view=tasks', '/plan?view=habits', '/brain']

const MIN_DX = 70 // px of horizontal travel
const MAX_SLOPE = 0.6 // |dy| / |dx| above this is a scroll, not a swipe
const EDGE = 24 // ignore swipes starting at the screen edge (system back gesture)

// Don't hijack swipes inside things that scroll sideways or take text.
const SKIP = 'input, textarea, select, .chips.scroll, .habits, .fan, .fan-scrim, .tiles .tile-flag, [data-no-swipe]'

function currentKey(path: string, view: string | null) {
  if (path === '/plan') return view === 'tasks' || view === 'habits' ? `/plan?view=${view}` : '/plan'
  if (path.startsWith('/people')) return path === '/people' ? '/people' : null // a person's page: no swipe
  return ORDER.includes(path) ? path : null
}

export default function SwipeNav() {
  const path = usePathname()
  const params = useSearchParams()
  const router = useRouter()
  const view = params.get('view')

  useEffect(() => {
    const key = currentKey(path, view)
    if (!key) return
    const idx = ORDER.indexOf(key)
    ORDER.forEach((h, i) => Math.abs(i - idx) === 1 && router.prefetch(h))

    let sx = 0
    let sy = 0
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
    }
    const end = (e: TouchEvent) => {
      if (!active) return
      active = false
      const t = e.changedTouches[0]
      const dx = t.clientX - sx
      const dy = t.clientY - sy
      if (Math.abs(dx) < MIN_DX || Math.abs(dy) / Math.abs(dx) > MAX_SLOPE) return
      if (window.getSelection()?.toString()) return
      const next = ORDER[idx + (dx < 0 ? 1 : -1)]
      if (!next) return
      router.push(next)
    }
    window.addEventListener('touchstart', start, { passive: true })
    window.addEventListener('touchend', end, { passive: true })
    return () => {
      window.removeEventListener('touchstart', start)
      window.removeEventListener('touchend', end)
    }
  }, [path, view, router])

  return null
}
