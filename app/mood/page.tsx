import Link from 'next/link'
import { loadDb } from '@/lib/db'
import { addDays, prettyDate, todayISO } from '@/lib/dates'
import { Icon } from '@/components/ui'
import MoodCheckin from '@/components/MoodCheckin'
import { MOODS } from '@/lib/mood'
import CopyText from '@/components/CopyText'
import { deleteMood } from '../actions'
import type { MoodEntry } from '@/lib/types'

export const dynamic = 'force-dynamic'

const avg = (xs: MoodEntry[]) => (xs.length ? xs.reduce((a, m) => a + m.mood, 0) / xs.length : 0)
const face = (v: number) => MOODS[Math.min(4, Math.max(0, Math.round(v) - 1))]

export default async function MoodPage() {
  const db = await loadDb()
  const today = todayISO()
  const moods = [...db.moods].sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time))
  const days = Array.from({ length: 14 }, (_, i) => addDays(today, i - 13))
  const last30 = moods.filter((m) => m.date >= addDays(today, -29))
  const overall = avg(last30)

  // Which triggers come with better or worse days than usual
  const counts = new Map<string, MoodEntry[]>()
  for (const m of last30) for (const t of m.triggers) counts.set(t, [...(counts.get(t) || []), m])
  const triggerStats = [...counts.entries()]
    .filter(([, xs]) => xs.length >= 2)
    .map(([t, xs]) => ({ t, n: xs.length, diff: avg(xs) - overall }))
    .sort((a, b) => a.diff - b.diff)
  const lifts = triggerStats.filter((x) => x.diff >= 0.3).reverse().slice(0, 4)
  const drains = triggerStats.filter((x) => x.diff <= -0.3).slice(0, 4)

  const byDay = new Map<string, MoodEntry[]>()
  for (const m of moods) byDay.set(m.date, [...(byDay.get(m.date) || []), m])

  const asText = moods
    .slice(0, 60)
    .map((m) => `${m.date} ${m.time} · ${face(m.mood).label}${m.feelings.length ? ` · ${m.feelings.join(', ')}` : ''}${m.triggers.length ? ` · because of ${m.triggers.join(', ')}` : ''}${m.text ? `\n  ${m.text}` : ''}`)
    .join('\n')

  return (
    <main className="page">
      <h1>Mood</h1>
      <p className="sub">Check in whenever. Patterns show up after a few days.</p>

      <div className="card pad" style={{ marginTop: 14 }}>
        <b style={{ fontWeight: 500 }}>How are you right now?</b>
        <MoodCheckin triggers={db.profile.moodTriggers} back="/mood" />
      </div>

      <h2>
        Last 2 weeks
        {last30.length > 0 && <span className="count">Avg {face(overall).label.toLowerCase()}</span>}
      </h2>
      <div className="card pad mood-chart" aria-label="Average mood per day">
        {days.map((d) => {
          const xs = byDay.get(d) || []
          const a = avg(xs)
          return (
            <div key={d} className="mood-col" title={`${d}: ${xs.length ? face(a).label : 'no check-in'}`}>
              <div className="mood-bar-wrap">{xs.length > 0 && <span className={`mood-bar m${Math.round(a)}`} style={{ height: `${(a / 5) * 100}%` }} />}</div>
              <span className={`small ${d === today ? '' : 'faint'}`}>{prettyDate(d, false).slice(0, 2)}</span>
            </div>
          )
        })}
      </div>

      {(lifts.length > 0 || drains.length > 0) && (
        <>
          <h2>What moves it</h2>
          <div className="trig-grid">
            <div className="card pad">
              <div className="small muted">
                <Icon name="trending-up" /> Better days
              </div>
              {lifts.length ? lifts.map((x) => <div key={x.t} className="trig-row"><span>{x.t}</span><span className="small muted">{x.n}×</span></div>) : <div className="small faint">Not yet</div>}
            </div>
            <div className="card pad">
              <div className="small muted">
                <Icon name="trending-down" /> Harder days
              </div>
              {drains.length ? drains.map((x) => <div key={x.t} className="trig-row"><span>{x.t}</span><span className="small muted">{x.n}×</span></div>) : <div className="small faint">Not yet</div>}
            </div>
          </div>
        </>
      )}

      <h2>
        Check-ins
        {moods.length > 0 && <CopyText text={asText} label="Copy" />}
      </h2>
      <div className="list">
        {moods.length === 0 && <div className="empty">No check-ins yet.</div>}
        {moods.slice(0, 50).map((m) => (
          <div key={m.id} className="item" style={{ alignItems: 'flex-start' }}>
            <span className={`mood-dot m${m.mood}`}>
              <Icon name={face(m.mood).icon} />
            </span>
            <div className="title">
              <div>
                {face(m.mood).label}
                {m.feelings.length > 0 && <span className="muted"> · {m.feelings.join(', ')}</span>}
              </div>
              {m.triggers.length > 0 && (
                <div className="chips" style={{ marginTop: 4 }}>
                  {m.triggers.map((t) => (
                    <span key={t} className="tag neutral">
                      {t}
                    </span>
                  ))}
                </div>
              )}
              {m.text && <div className="small" style={{ marginTop: 4 }}>{m.text}</div>}
              <div className="small faint">
                {m.date === today ? 'Today' : prettyDate(m.date, false)} · {m.time}
                {m.energy ? ` · ${['low', 'okay', 'high'][m.energy - 1]} energy` : ''}
              </div>
            </div>
            <form action={deleteMood}>
              <input type="hidden" name="id" value={m.id} />
              <button className="icon-btn" aria-label="Delete check-in">
                <Icon name="trash" />
              </button>
            </form>
          </div>
        ))}
      </div>
      <p className="small faint" style={{ marginTop: 10 }}>
        <Link href="/brain">Back to brain</Link>
      </p>
    </main>
  )
}
