import Link from 'next/link'
import { loadDb } from '@/lib/db'
import { prettyDate, todayISO } from '@/lib/dates'
import { foodLine, PLACE_ICON, placeOptions, placeStats } from '@/lib/food'
import { personOptions } from '@/lib/options'
import { Icon } from '@/components/ui'
import FoodForm from '@/components/FoodForm'
import CopyText from '@/components/CopyText'
import FoodRow from '@/components/FoodRow'

export const dynamic = 'force-dynamic'

export default async function FoodPage({ searchParams }: { searchParams: Promise<{ q?: string; f?: string }> }) {
  const { q = '', f = 'recent' } = await searchParams
  const db = await loadDb()
  const today = todayISO()
  const query = q.trim().toLowerCase()
  const placeName = (id?: string) => db.places.find((p) => p.id === id)?.name || ''
  const logs = [...db.food]
    .filter((x) => !query || x.dish.toLowerCase().includes(query) || placeName(x.placeId).toLowerCase().includes(query) || (x.notes || '').toLowerCase().includes(query))
    .filter((x) => (f === 'again' ? x.again === 'yes' || (x.rating || 0) >= 4 : f === 'avoid' ? x.again === 'no' || (x.rating && x.rating <= 2) : true))
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
  const places = db.places
    .map((p) => ({ p, ...placeStats(db, p) }))
    .filter(({ p }) => !query || p.name.toLowerCase().includes(query) || (p.area || '').toLowerCase().includes(query))
    .sort((a, b) => (b.last || '').localeCompare(a.last || ''))

  return (
    <main className="page">
      <h1>Food</h1>
      <p className="sub">Dishes worth remembering, and the ones to skip.</p>

      <form className="row" style={{ marginTop: 10 }}>
        <input type="search" name="q" defaultValue={q} placeholder="Search dishes and places" aria-label="Search food" />
        <input type="hidden" name="f" value={f} />
      </form>

      <details className="card" style={{ marginTop: 12 }} open={db.food.length === 0}>
        <summary className="disclosure">
          <Icon name="plus" /> Log something you ate
          <Icon name="chevron-right" className="chev" />
        </summary>
        <div className="disclosure-body">
          <FoodForm places={placeOptions(db)} people={personOptions(db)} back="/food" />
        </div>
      </details>

      <h2>Places {places.length > 0 && <span className="count">{places.length}</span>}</h2>
      {places.length === 0 ? (
        <div className="card empty">Places appear here once you log a dish at one.</div>
      ) : (
        <div className="place-grid">
          {places.map(({ p, avg, logs: l, last }) => (
            <Link key={p.id} href={`/food/place/${p.id}`} className="card place-tile">
              <span className="place-icon">
                <Icon name={PLACE_ICON[p.kind]} />
              </span>
              <b className="truncate">{p.name}</b>
              <span className="small muted truncate">{p.area || p.kind}</span>
              <span className="small">
                {avg ? `★ ${avg.toFixed(1)}` : 'Not rated'} · {l.length} dish{l.length === 1 ? '' : 'es'}
              </span>
              {last && <span className="small faint">{last === today ? 'Today' : prettyDate(last, false)}</span>}
            </Link>
          ))}
        </div>
      )}

      <h2>
        Dishes
        {logs.length > 0 && <CopyText text={['Food log', '', ...logs.map((x) => foodLine(db, x))].join('\n')} />}
      </h2>
      <div className="chips scroll" style={{ marginBottom: 10 }}>
        {(
          [
            ['recent', 'Recent'],
            ['again', 'Order again'],
            ['avoid', 'Skip next time'],
          ] as const
        ).map(([k, l]) => (
          <Link key={k} href={`/food?f=${k}${q ? `&q=${encodeURIComponent(q)}` : ''}`} className={`chip ${f === k ? 'on' : ''}`}>
            {l}
          </Link>
        ))}
      </div>
      <div className="list">
        {logs.length === 0 && <div className="empty">Nothing here yet.</div>}
        {logs.map((x) => (
          <FoodRow key={x.id} x={x} place={placeName(x.placeId)} placeId={x.placeId} today={today} />
        ))}
      </div>
    </main>
  )
}

