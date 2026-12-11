'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { QUICK_TYPES } from '@/lib/quicktypes'

const TABS = [
  { href: '/', label: 'Home', icon: 'home' },
  { href: '/people', label: 'People', icon: 'users' },
  { href: '/add', label: 'Add', icon: 'plus', center: true },
  { href: '/plan', label: 'Plan', icon: 'calendar-event' },
  { href: '/brain', label: 'Brain', icon: 'brain' },
]

const RADIUS = 136
const HOLD_MS = 260 // press this long, or slide off the button, to start dragging
const HIT_RADIUS = 46

// Offsets of each item from the + button's centre, along a semicircle from 165° to 15°.
const POINTS = QUICK_TYPES.map((_, i) => {
  const deg = 165 - (150 / (QUICK_TYPES.length - 1)) * i
  const rad = (deg * Math.PI) / 180
  return { x: Math.round(Math.cos(rad) * RADIUS), y: Math.round(-Math.sin(rad) * RADIUS) }
})

function FanMenu({ open, hot, onPick }: { open: boolean; hot: number; onPick: () => void }) {
  return (
    <div className={`fan ${open ? 'open' : ''}`} aria-hidden={!open}>
      {QUICK_TYPES.map((q, i) => (
        <Link
          key={q.type}
          href={`/add?type=${q.type}`}
          className={`fan-item ${hot === i ? 'hot' : ''}`}
          tabIndex={open ? 0 : -1}
          onClick={onPick}
          style={{ ['--x' as string]: `${POINTS[i].x}px`, ['--y' as string]: `${POINTS[i].y}px`, transitionDelay: open ? `${i * 22}ms` : '0ms' }}
        >
          <span className="fan-btn">
            <i className={`ti ti-${q.icon}`} aria-hidden="true" />
          </span>
          <span className="fan-label">{q.label}</span>
        </Link>
      ))}
    </div>
  )
}

export default function BottomNav() {
  const path = usePathname()
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [hot, setHot] = useState(-1)
  const btn = useRef<HTMLButtonElement>(null)
  const press = useRef<{ x: number; y: number; cx: number; cy: number; timer: ReturnType<typeof setTimeout> | null; dragging: boolean; wasOpen: boolean } | null>(null)

  useEffect(() => {
    setOpen(false)
    setHot(-1)
  }, [path])
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])
  useEffect(() => {
    // Warm the add page so picking an item opens instantly.
    router.prefetch('/add')
  }, [router])

  const nearest = (px: number, py: number, p = press.current) => {
    if (!p) return -1
    let best = -1
    let bestD = HIT_RADIUS
    POINTS.forEach((pt, i) => {
      const d = Math.hypot(px - (p.cx + pt.x), py - (p.cy + pt.y))
      if (d < bestD) {
        bestD = d
        best = i
      }
    })
    return best
  }

  const startDrag = () => {
    const p = press.current
    if (!p || p.dragging) return
    p.dragging = true
    setOpen(true)
  }

  const onPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    e.currentTarget.setPointerCapture(e.pointerId)
    press.current = { x: e.clientX, y: e.clientY, cx: r.left + r.width / 2, cy: r.top + r.height / 2, timer: null, dragging: false, wasOpen: open }
    if (!open) press.current.timer = setTimeout(startDrag, HOLD_MS)
  }

  const onPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const p = press.current
    if (!p) return
    if (!p.dragging && !p.wasOpen && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 14) startDrag()
    if (p.dragging || p.wasOpen) setHot(nearest(e.clientX, e.clientY))
  }

  const onPointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    const p = press.current
    press.current = null
    if (!p) return
    if (p.timer) clearTimeout(p.timer)
    const pick = p.dragging || p.wasOpen ? nearest(e.clientX, e.clientY, p) : -1
    setHot(-1)
    if (pick >= 0) {
      setOpen(false)
      router.push(`/add?type=${QUICK_TYPES[pick].type}`)
      return
    }
    // A plain tap toggles. Releasing a drag away from any item leaves the menu open to tap.
    if (!p.dragging) setOpen((o) => !o)
  }

  const onPointerCancel = () => {
    if (press.current?.timer) clearTimeout(press.current.timer)
    press.current = null
    setHot(-1)
  }

  if (path === '/login') return null
  return (
    <>
      <div className={`fan-scrim ${open ? 'open' : ''}`} onClick={() => setOpen(false)} aria-hidden="true" />
      <nav className="nav" aria-label="Main">
        <div className="nav-inner">
          {TABS.map((t) => {
            const on = t.href === '/' ? path === '/' : path.startsWith(t.href)
            if (t.center)
              return (
                <div key={t.href} className="fan-anchor">
                  <FanMenu open={open} hot={hot} onPick={() => setOpen(false)} />
                  <button
                    ref={btn}
                    type="button"
                    className={`plus ${open ? 'open' : ''}`}
                    aria-label={open ? 'Close quick add' : 'Quick add. Tap, or hold and slide to a type'}
                    aria-expanded={open}
                    onPointerDown={onPointerDown}
                    onPointerMove={onPointerMove}
                    onPointerUp={onPointerUp}
                    onPointerCancel={onPointerCancel}
                    onContextMenu={(e) => e.preventDefault()}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        setOpen((o) => !o)
                      }
                    }}
                  >
                    <i className="ti ti-plus" aria-hidden="true" />
                  </button>
                </div>
              )
            return (
              <Link key={t.href} href={t.href} className={on ? 'on' : ''}>
                <i className={`ti ti-${t.icon}`} aria-hidden="true" />
                {t.label}
              </Link>
            )
          })}
        </div>
      </nav>
    </>
  )
}
