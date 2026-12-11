import Link from 'next/link'
import { loadDb } from '@/lib/db'
import { daysBetween, prettyDate, todayISO } from '@/lib/dates'
import { Icon } from '@/components/ui'
import { SaveButton, DateInput } from '@/components/TaskControls'
import { saveTrip } from '../actions'

export const dynamic = 'force-dynamic'

export default async function TripsPage() {
  const db = await loadDb()
  const today = todayISO()
  const trips = db.projects.filter((p) => p.kind === 'trip' && !p.archived)
  const upcoming = trips.filter((t) => !t.endDate || t.endDate >= today).sort((a, b) => (a.startDate || '9999').localeCompare(b.startDate || '9999'))
  const past = trips.filter((t) => t.endDate && t.endDate < today).sort((a, b) => (b.endDate || '').localeCompare(a.endDate || ''))

  const Card = ({ t }: { t: (typeof trips)[number] }) => {
    const prep = t.checklist || []
    const done = prep.filter((c) => c.done).length
    const soon = t.startDate && t.startDate >= today ? daysBetween(today, t.startDate) : null
    return (
      <Link href={`/trips/${t.id}`} className="item">
        <span className="trip-icon sm">
          <Icon name="plane" />
        </span>
        <div className="title">
          <div className="truncate">{t.name}</div>
          <div className="small muted truncate">
            {t.destination || 'No destination'}
            {t.startDate ? ` · ${prettyDate(t.startDate, false)}` : ''}
          </div>
        </div>
        {soon !== null && <span className="tag neutral">{soon === 0 ? 'today' : `${soon}d`}</span>}
        {prep.length > 0 && (
          <span className="small muted">
            {done}/{prep.length}
          </span>
        )}
        <Icon name="chevron-right" className="faint" />
      </Link>
    )
  }

  return (
    <main className="page">
      <h1>Trips</h1>
      <p className="sub">Plan the days, tick off what to sort before you go, and keep trip tasks together.</p>

      <h2>Coming up</h2>
      <div className="list">
        {upcoming.length === 0 && <div className="empty">No trips planned yet.</div>}
        {upcoming.map((t) => (
          <Card key={t.id} t={t} />
        ))}
      </div>

      <h2>Plan a trip</h2>
      <form action={saveTrip} className="card pad form-grid">
        <label className="field full">
          Name
          <input type="text" name="name" required placeholder="Goa with college friends" />
        </label>
        <label className="field full">
          Destination
          <input type="text" name="destination" placeholder="Goa" />
        </label>
        <label className="field">
          From
          <DateInput name="startDate" label="From" />
        </label>
        <label className="field">
          To
          <DateInput name="endDate" label="To" />
        </label>
        <label className="row small full">
          <input type="checkbox" name="starter" defaultChecked /> Start with a common prep list
        </label>
        <SaveButton className="btn primary full" savedText="Trip created">Create trip</SaveButton>
      </form>

      {past.length > 0 && (
        <>
          <h2>Past trips</h2>
          <div className="list">
            {past.map((t) => (
              <Card key={t.id} t={t} />
            ))}
          </div>
        </>
      )}
    </main>
  )
}
