'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useState, useTransition } from 'react'
import { createPortal } from 'react-dom'
import { getSidebarData, logout, saveProfile, setTheme } from '@/app/actions'
import { HOME_SECTIONS } from '@/lib/home'
import type { Profile } from '@/lib/types'
import { toast } from '@/lib/toast'

type Data = Awaited<ReturnType<typeof getSidebarData>>
type Theme = 'system' | 'light' | 'dark'

const NAV = [
  ['/', 'home', 'Home', 'task'],
  ['/people', 'users', 'People', 'people'],
  ['/plan', 'calendar', 'Agenda', 'task'],
  ['/plan?view=tasks', 'checklist', 'Tasks', 'task'],
  ['/plan?view=tasks&f=groups', 'folders', 'Groups', 'task'],
  ['/plan?view=habits', 'repeat', 'Habits', 'habit'],
  ['/trips', 'plane', 'Trips', 'trip'],
  ['/food', 'tools-kitchen-2', 'Food', 'food'],
  ['/mood', 'mood-smile', 'Mood', 'mood'],
  ['/brain', 'brain', 'Brain', 'brain'],
] as const

const EMOJI = ['🙂', '😎', '🌿', '🎨', '☕', '🧠', '🌙', '⚡', '🐼', '🦊']

function applyTheme(t: Theme) {
  const el = document.documentElement
  if (t === 'system') delete el.dataset.theme
  else el.dataset.theme = t
}

export default function Sidebar({ initialTheme }: { initialTheme: Theme }) {
  const [open, setOpen] = useState(false)
  const [closing, setClosing] = useState(false)
  const close = () => {
    setClosing(true)
    setTimeout(() => {
      setOpen(false)
      setClosing(false)
    }, 230)
  }
  const [data, setData] = useState<Data | null>(null)
  const [theme, setThemeState] = useState<Theme>(initialTheme)
  const [profile, setProfile] = useState<Profile>({})
  const [, start] = useTransition()
  const path = usePathname()

  useEffect(() => setOpen(false), [path])
  useEffect(() => {
    if (!open) return
    getSidebarData().then((d) => {
      setData(d)
      setProfile(d.profile)
    })
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close()
    window.addEventListener('keydown', onKey)
    document.body.classList.add('sheet-open')
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.classList.remove('sheet-open')
    }
  }, [open])

  if (path === '/login') return null
  const hidden = new Set(profile.homeSections || [])

  const pickTheme = (t: Theme) => {
    setThemeState(t)
    applyTheme(t)
    start(() => setTheme(t))
  }

  return (
    <>
      <button type="button" className="menu-btn" onClick={() => setOpen(true)} aria-label="Open menu" aria-expanded={open}>
        {profile.emoji ? <span className="menu-emoji">{profile.emoji}</span> : <i className="ti ti-menu-2" aria-hidden="true" />}
      </button>
      {open &&
        createPortal(
          <div className={`drawer-scrim ${closing ? 'closing' : ''}`} onClick={close}>
            <aside className="drawer" role="dialog" aria-modal="true" aria-label="Menu" onClick={(e) => e.stopPropagation()}>
              <div className="row">
                <span className="drawer-avatar">{profile.emoji || (profile.name ? profile.name[0].toUpperCase() : <i className="ti ti-user" aria-hidden="true" />)}</span>
                <div className="grow" style={{ minWidth: 0 }}>
                  <b className="truncate" style={{ display: 'block', fontWeight: 500 }}>
                    {profile.name || 'Your second brain'}
                  </b>
                  <span className="small muted">
                    {data ? `${data.counts.tasks} open tasks · ${data.counts.people} people` : 'Loading…'}
                  </span>
                </div>
                <button type="button" className="icon-btn" onClick={close} aria-label="Close menu">
                  <i className="ti ti-x" aria-hidden="true" />
                </button>
              </div>

              <nav className="drawer-nav" aria-label="All sections">
                {NAV.map(([href, icon, label, hue], i) => (
                  <Link key={href} href={href} style={{ ['--i' as string]: i }} className={`hue-${hue} ${path === href.split('?')[0] && !href.includes('?') ? 'on' : ''}`}>
                    <i className={`ti ti-${icon}`} aria-hidden="true" />
                    <span className="grow">{label}</span>
                    {label === 'Trips' && data?.counts.trips ? <span className="small muted">{data.counts.trips}</span> : null}
                    {label === 'Mood' && data && !data.counts.moodToday ? <span className="dot-new" aria-label="No check-in today" /> : null}
                  </Link>
                ))}
              </nav>

              <section className="drawer-sec">
                <div className="small muted">Appearance</div>
                <div className="seg">
                  {(
                    [
                      ['system', 'device-mobile', 'Auto'],
                      ['light', 'sun', 'Light'],
                      ['dark', 'moon', 'Dark'],
                    ] as const
                  ).map(([k, icon, l]) => (
                    <button key={k} type="button" className={theme === k ? 'on' : ''} onClick={() => pickTheme(k)}>
                      <i className={`ti ti-${icon}`} aria-hidden="true" /> {l}
                    </button>
                  ))}
                </div>
              </section>

              <form
                className="drawer-sec stack"
                action={(f) =>
                  start(async () => {
                    await saveProfile(f)
                    toast({ text: 'Profile saved' })
                  })
                }
              >
                <div className="small muted">Profile</div>
                <input type="text" name="name" value={profile.name || ''} onChange={(e) => setProfile({ ...profile, name: e.target.value })} placeholder="Your name, for the greeting" aria-label="Name" />
                <input type="hidden" name="emoji" value={profile.emoji || ''} />
                <div className="emoji-row" role="radiogroup" aria-label="Avatar">
                  {EMOJI.map((e) => (
                    <button key={e} type="button" role="radio" aria-checked={profile.emoji === e} className={profile.emoji === e ? 'on' : ''} onClick={() => setProfile({ ...profile, emoji: profile.emoji === e ? '' : e })}>
                      {e}
                    </button>
                  ))}
                </div>
                <div className="small muted" style={{ marginTop: 6 }}>
                  Show on Home
                </div>
                <input type="hidden" name="homeField" value="1" />
                <div className="toggles">
                  {HOME_SECTIONS.map(([k, label]) => (
                    <label key={k} className="toggle-row">
                      <span className="grow">{label}</span>
                      <input
                        type="checkbox"
                        name="home"
                        value={k}
                        checked={!hidden.has(k)}
                        onChange={(e) => {
                          const next = new Set(hidden)
                          if (e.target.checked) next.delete(k)
                          else next.add(k)
                          setProfile({ ...profile, homeSections: [...next] })
                        }}
                        className="switch"
                      />
                    </label>
                  ))}
                </div>
                <button className="btn primary">Save</button>
              </form>

              <section className="drawer-sec stack">
                <div className="small muted">More</div>
                <Link href="/brain" className="drawer-link">
                  <i className="ti ti-bell" aria-hidden="true" /> Notifications and AI
                </Link>
                <a href="/api/export" className="drawer-link">
                  <i className="ti ti-download" aria-hidden="true" /> Export all data
                </a>
                {data?.passwordOn && (
                  <button type="button" className="drawer-link" onClick={() => start(() => logout())}>
                    <i className="ti ti-logout" aria-hidden="true" /> Sign out
                  </button>
                )}
              </section>
            </aside>
          </div>,
          document.body,
        )}
    </>
  )
}
