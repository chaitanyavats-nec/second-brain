import Link from 'next/link'
import { notFound } from 'next/navigation'
import { loadDb } from '@/lib/db'
import { todayISO } from '@/lib/dates'
import { foodLine, PLACE_ICON, placeOptions, placeStats } from '@/lib/food'
import { personOptions } from '@/lib/options'
import { Icon } from '@/components/ui'
import FoodForm from '@/components/FoodForm'
import FoodRow from '@/components/FoodRow'
import CopyText from '@/components/CopyText'
import { SaveButton } from '@/components/TaskControls'
import { deleteFood, deletePlace, savePlace } from '../../../actions'

export const dynamic = 'force-dynamic'

export default async function PlacePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const db = await loadDb()
  const p = db.places.find((x) => x.id === id)
  if (!p) notFound()
  const today = todayISO()
  const { logs, avg, favourites, avoid } = placeStats(db, p)
  const sorted = [...logs].sort((a, b) => b.date.localeCompare(a.date))
  const maps = p.mapsUrl || `https://maps.google.com/?q=${encodeURIComponent([p.name, p.area].filter(Boolean).join(' '))}`
  const people = [...new Set(logs.flatMap((l) => l.withIds || []))].map((pid) => db.people.find((x) => x.id === pid)).filter(Boolean)

  return (
    <main className="page">
      <Link href="/food" className="row small muted" style={{ marginBottom: 12 }}>
        <Icon name="chevron-left" /> Food
      </Link>
      <div className="card pad">
        <div className="row">
          <span className="place-icon lg">
            <Icon name={PLACE_ICON[p.kind]} />
          </span>
          <div className="grow" style={{ minWidth: 0 }}>
            <h1 className="truncate">{p.name}</h1>
            <p className="sub">
              {[p.kind, p.area].filter(Boolean).join(' · ')}
              {avg ? ` · ★ ${avg.toFixed(1)}` : ''}
            </p>
          </div>
        </div>
        <div className="row wrap" style={{ marginTop: 12 }}>
          <a className="btn small" href={maps} target="_blank" rel="noreferrer">
            <Icon name="map-pin" /> Maps
          </a>
          <CopyText
            className="btn small"
            label="Copy"
            text={[`${p.name}${p.area ? `, ${p.area}` : ''}`, favourites.length ? `\nGet: ${favourites.map((f) => f.dish).join(', ')}` : '', avoid.length ? `Skip: ${avoid.map((f) => f.dish).join(', ')}` : '', maps].filter(Boolean).join('\n')}
          />
        </div>
        {people.length > 0 && <p className="small muted" style={{ marginTop: 10 }}>Been here with {people.map((x) => x!.name).join(', ')}</p>}
      </div>

      {favourites.length > 0 && (
        <>
          <h2>Order again</h2>
          <div className="chips">
            {[...new Set(favourites.map((f) => f.dish))].map((d) => (
              <span key={d} className="chip on">
                <Icon name="heart" /> {d}
              </span>
            ))}
          </div>
        </>
      )}
      {avoid.length > 0 && (
        <>
          <h2>Skip next time</h2>
          <div className="chips">
            {[...new Set(avoid.map((f) => f.dish))].map((d) => (
              <span key={d} className="chip">
                <Icon name="ban" /> {d}
              </span>
            ))}
          </div>
        </>
      )}

      <h2>
        Everything you&apos;ve had
        {sorted.length > 0 && <CopyText text={[p.name, '', ...sorted.map((f) => foodLine(db, f))].join('\n')} />}
      </h2>
      <div className="list">
        {sorted.map((x) => (
          <details key={x.id}>
            <summary>
              <FoodRow x={x} place="" today={today} />
            </summary>
            <div style={{ padding: '4px 12px 12px' }}>
              <FoodForm places={placeOptions(db)} people={personOptions(db)} entry={x} back={`/food/place/${p.id}`} />
              <form action={deleteFood} style={{ marginTop: 8 }}>
                <input type="hidden" name="id" value={x.id} />
                <button className="btn small ghost danger">Delete</button>
              </form>
            </div>
          </details>
        ))}
      </div>

      <details className="card" style={{ marginTop: 12 }}>
        <summary className="disclosure">
          <Icon name="plus" /> Log a dish here
          <Icon name="chevron-right" className="chev" />
        </summary>
        <div className="disclosure-body">
          <FoodForm places={placeOptions(db)} people={personOptions(db)} placeId={p.id} back={`/food/place/${p.id}`} />
        </div>
      </details>

      <details className="card" style={{ marginTop: 10 }}>
        <summary className="disclosure">
          <Icon name="settings" /> Place details
          <Icon name="chevron-right" className="chev" />
        </summary>
        <form action={savePlace} className="disclosure-body form-grid">
          <input type="hidden" name="id" value={p.id} />
          <label className="field full">
            Name
            <input type="text" name="name" defaultValue={p.name} />
          </label>
          <label className="field">
            Kind
            <select name="kind" defaultValue={p.kind}>
              {Object.keys(PLACE_ICON).map((k) => (
                <option key={k} value={k}>
                  {k[0].toUpperCase() + k.slice(1)}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            Area
            <input type="text" name="area" defaultValue={p.area || ''} />
          </label>
          <label className="field full">
            Maps link
            <input type="url" name="mapsUrl" defaultValue={p.mapsUrl || ''} placeholder="Paste from Google Maps" />
          </label>
          <SaveButton className="btn primary" savedText="Place saved" />
        </form>
        <form action={deletePlace} className="disclosure-body" style={{ paddingTop: 0 }}>
          <input type="hidden" name="id" value={p.id} />
          <button className="btn small ghost danger">Delete place (keeps the dishes)</button>
        </form>
      </details>
    </main>
  )
}
