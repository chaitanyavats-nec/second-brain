'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'
import { QUICK_TYPES } from '@/lib/quicktypes'

const TABS = [
  { href: '/', label: 'Home', icon: 'home' },
  { href: '/people', label: 'People', icon: 'users' },
  { href: '/add', label: 'Add', icon: 'plus', center: true },
  { href: '/plan', label: 'Plan', icon: 'calendar-event' },
  { href: '/brain', label: 'Brain', icon: 'brain' },
]


const RADIUS = 136

function FanMenu({ open, onPick }: { open: boolean; onPick: () => void }) {
  const n = QUICK_TYPES.length
  return (
    <div className={`fan ${open ? 'open' : ''}`} aria-hidden={!open}>
      {QUICK_TYPES.map((q, i) => {
        // spread across a semicircle, 165° to 15°, so end buttons clear the nav edge
        const deg = 165 - (150 / (n - 1)) * i
        const rad = (deg * Math.PI) / 180
        const x = Math.round(Math.cos(rad) * RADIUS)
        const y = Math.round(-Math.sin(rad) * RADIUS)
        return (
          <Link
            key={q.type}
            href={`/add?type=${q.type}`}
            className="fan-item"
            tabIndex={open ? 0 : -1}
            onClick={onPick}
            style={{ ['--x' as string]: `${x}px`, ['--y' as string]: `${y}px`, transitionDelay: open ? `${i * 22}ms` : '0ms' }}
          >
            <span className="fan-btn">
              <i className={`ti ti-${q.icon}`} aria-hidden="true" />
            </span>
            <span className="fan-label">{q.label}</span>
          </Link>
        )
      })}
    </div>
  )
}

export default function BottomNav() {
  const path = usePathname()
  const [open, setOpen] = useState(false)

  useEffect(() => setOpen(false), [path])
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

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
                  <FanMenu open={open} onPick={() => setOpen(false)} />
                  <button
                    type="button"
                    className={`plus ${open ? 'open' : ''}`}
                    aria-label={open ? 'Close quick add' : 'Quick add'}
                    aria-expanded={open}
                    onClick={() => setOpen((o) => !o)}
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
