import Link from 'next/link'
import { notFound } from 'next/navigation'
import { loadDb } from '@/lib/db'
import { addDays, daysBetween, prettyDate, todayISO } from '@/lib/dates'
import { taskGroupIds } from '@/lib/types'
import { Icon, TaskRow } from '@/components/ui'
import { DateInput, SaveButton } from '@/components/TaskControls'
import PrepCheck from '@/components/PrepCheck'
import CopyText from '@/components/CopyText'
import { tasksAsText } from '@/lib/astext'
import { NoteEditor, NoteView } from '@/components/Notes'
import { addPrep, addStop, addTask, convertToTrip, linkGroup, removePrep, removeStop, saveTrip } from '../../actions'

export const dynamic = 'force-dynamic'

function tripStatus(start: string | undefined, end: string | undefined, today: string) {
  if (!start) return 'No dates yet'
  const e = end || start
  if (today < start) {
    const n = daysBetween(today, start)
    return n === 1 ? 'Tomorrow' : `In ${n} days`
  }
  if (today <= e) return `Day ${daysBetween(start, today) + 1} of ${daysBetween(start, e) + 1}`
  return 'Done'
}

export default async function TripPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const db = await loadDb()
  const trip = db.projects.find((p) => p.id === id)
  if (!trip) notFound()
  const today = todayISO()
  const prep = trip.checklist || []
  const prepDone = prep.filter((c) => c.done).length
  const linked = db.projects.filter((p) => p.parentId === trip.id && !p.archived)
  const groupIds = [trip.id, ...linked.map((g) => g.id)]
  const tasks = db.tasks.filter((t) => t.status !== 'done' && taskGroupIds(t).some((g) => groupIds.includes(g)))
  const linkable = db.projects.filter((p) => !p.archived && p.id !== trip.id && p.kind !== 'trip' && p.parentId !== trip.id)

  const days: string[] = []
  if (trip.startDate) for (let d = trip.startDate; d <= (trip.endDate || trip.startDate) && days.length < 60; d = addDays(d, 1)) days.push(d)
  const stops = [...(trip.itinerary || [])].sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999') || (a.time || '99').localeCompare(b.time || '99'))
  const byDay = new Map<string, typeof stops>()
  for (const st of stops) {
    const k = st.date || ''
    byDay.set(k, [...(byDay.get(k) || []), st])
  }
  const dayKeys = [...new Set([...days, ...byDay.keys()])].sort((a, b) => (a || '9999').localeCompare(b || '9999'))

  return (
    <main className="page">
      <Link href="/trips" className="row small muted" style={{ marginBottom: 12 }}>
        <Icon name="chevron-left" /> Trips
      </Link>

      <div className="trip-hero card pad">
        <div className="row">
          <span className="trip-icon">
            <Icon name="plane" />
          </span>
          <div className="grow">
            <h1>{trip.name}</h1>
            <p className="sub">
              {trip.destination || 'Somewhere'}
              {trip.startDate ? ` · ${prettyDate(trip.startDate, false)}${trip.endDate && trip.endDate !== trip.startDate ? ` to ${prettyDate(trip.endDate, false)}` : ''}` : ''}
            </p>
          </div>
        </div>
        <div className="trip-stats">
          <div>
            <b>{tripStatus(trip.startDate, trip.endDate, today)}</b>
            <span>When</span>
          </div>
          <div>
            <b>
              {prepDone}/{prep.length}
            </b>
            <span>Prepared</span>
          </div>
          <div>
            <b>{tasks.length}</b>
            <span>To do</span>
          </div>
        </div>
        {prep.length > 0 && (
          <div className="progress" style={{ margin: '10px 0 0' }} aria-hidden="true">
            <span style={{ width: `${Math.round((prepDone / prep.length) * 100)}%` }} />
          </div>
        )}
      </div>

      {trip.notes && (
        <div className="card pad" style={{ marginTop: 12 }}>
          <NoteView text={trip.notes} />
        </div>
      )}

      <h2>
        Before you go
        {prep.length > 0 && <CopyText text={[`${trip.name}: before you go`, '', ...prep.map((c) => `- [${c.done ? 'x' : ' '}] ${c.text}`)].join('\n')} />}
      </h2>
      <div className="list">
        {prep.length === 0 && (
          <form action={addPrep} className="item">
            <input type="hidden" name="id" value={trip.id} />
            <input type="hidden" name="common" value="1" />
            <span className="title small muted">Start from a common list: ID, tickets, stay, insurance, packing…</span>
            <SaveButton className="btn small" savedText="Added">Use it</SaveButton>
          </form>
        )}
        {prep.map((c) => (
          <div key={c.id} className="item">
            <PrepCheck tripId={trip.id} itemId={c.id} done={c.done} text={c.text} />
            <form action={removePrep}>
              <input type="hidden" name="id" value={trip.id} />
              <input type="hidden" name="itemId" value={c.id} />
              <button className="icon-btn" aria-label={`Remove ${c.text}`}>
                <Icon name="x" />
              </button>
            </form>
          </div>
        ))}
        <form action={addPrep} className="item inline-add">
          <input type="hidden" name="id" value={trip.id} />
          <Icon name="plus" className="faint" />
          <input type="text" name="text" placeholder="Visa, swimsuit, book cab to airport" required aria-label="Add a prerequisite" />
          <SaveButton className="btn small primary" savedText="Added">Add</SaveButton>
        </form>
      </div>

      <h2>
        Itinerary
        {stops.length > 0 && (
          <CopyText
            text={[
              `${trip.name}${trip.destination ? `, ${trip.destination}` : ''}`,
              ...dayKeys.flatMap((d) => [
                '',
                d ? `Day ${days.indexOf(d) + 1} · ${prettyDate(d, false)}` : 'No date yet',
                ...(byDay.get(d) || []).map((st) => `- ${st.time ? `${st.time} ` : ''}${st.text}${st.place ? ` (${st.place})` : ''}`),
              ]),
            ].join('\n')}
          />
        )}
      </h2>
      <div className="stack">
        {dayKeys.length === 0 && <div className="card empty">Add dates to the trip to plan it day by day, or add a stop below.</div>}
        {dayKeys.map((d, i) => (
          <section key={d || 'undated'} className="list">
            <div className="group-head">
              <b>{d ? `Day ${days.indexOf(d) >= 0 ? days.indexOf(d) + 1 : i + 1} · ${prettyDate(d, false)}` : 'No date yet'}</b>
            </div>
            {(byDay.get(d) || []).length === 0 && <div className="empty small">Nothing planned</div>}
            {(byDay.get(d) || []).map((st) => (
              <div key={st.id} className="item">
                <span className="small muted stop-time">{st.time || '—'}</span>
                <div className="title">
                  <div>{st.text}</div>
                  {st.place && (
                    <a className="small muted" href={`https://maps.google.com/?q=${encodeURIComponent(st.place)}`} target="_blank" rel="noreferrer">
                      <Icon name="map-pin" /> {st.place}
                    </a>
                  )}
                </div>
                <form action={removeStop}>
                  <input type="hidden" name="id" value={trip.id} />
                  <input type="hidden" name="stopId" value={st.id} />
                  <button className="icon-btn" aria-label={`Remove ${st.text}`}>
                    <Icon name="x" />
                  </button>
                </form>
              </div>
            ))}
          </section>
        ))}
        <form action={addStop} className="card pad form-grid">
          <input type="hidden" name="id" value={trip.id} />
          <label className="field full">
            Plan
            <input type="text" name="text" required placeholder="Check in, beach shack lunch, sunset at the fort" />
          </label>
          <label className="field">
            Day
            {days.length ? (
              <select name="date" defaultValue={days.includes(today) ? today : days[0]}>
                {days.map((d, i) => (
                  <option key={d} value={d}>
                    Day {i + 1} · {prettyDate(d, false)}
                  </option>
                ))}
              </select>
            ) : (
              <DateInput name="date" label="Day" />
            )}
          </label>
          <label className="field">
            Time
            <input type="time" name="time" />
          </label>
          <label className="field full">
            Place (optional, opens in Maps)
            <input type="text" name="place" placeholder="Fort Aguada" />
          </label>
          <SaveButton className="btn primary full" savedText="Added to itinerary">Add to itinerary</SaveButton>
        </form>
      </div>

      <h2>
        To do for this trip
        {tasks.length > 0 && <CopyText text={tasksAsText(`${trip.name}: to do`, tasks, today)} />}
      </h2>
      <div className="list">
        {tasks.map((t) => (
          <TaskRow key={t.id} task={t} today={today} showPlan />
        ))}
        <form action={addTask} className="item inline-add">
          <input type="hidden" name="projectIds" value={trip.id} />
          <input type="hidden" name="back" value={`/trips/${trip.id}`} />
          <Icon name="plus" className="faint" />
          <input type="text" name="title" placeholder="Book airport cab" required aria-label="New task for this trip" />
          <input type="date" name="due" aria-label="Due" className="inline-date" />
          <SaveButton className="btn small primary" savedText="Added">Add</SaveButton>
        </form>
      </div>

      <h2>Linked groups</h2>
      <div className="list">
        {linked.map((g) => (
          <div key={g.id} className="item">
            <Icon name="folder" className="faint" />
            <Link href="/plan?view=tasks&f=groups" className="title truncate">
              {g.name}
            </Link>
            <span className="small muted">{db.tasks.filter((t) => t.status !== 'done' && taskGroupIds(t).includes(g.id)).length} open</span>
            <form action={linkGroup}>
              <input type="hidden" name="tripId" value={trip.id} />
              <input type="hidden" name="groupId" value={g.id} />
              <input type="hidden" name="unlink" value="1" />
              <button className="icon-btn" aria-label={`Unlink ${g.name}`}>
                <Icon name="unlink" />
              </button>
            </form>
          </div>
        ))}
        {linkable.length > 0 ? (
          <form action={linkGroup} className="item inline-add">
            <input type="hidden" name="tripId" value={trip.id} />
            <Icon name="link" className="faint" />
            <select name="groupId" aria-label="Group to link" required defaultValue="">
              <option value="" disabled>
                Link a group, e.g. Shopping
              </option>
              {linkable.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
            <SaveButton className="btn small primary" savedText="Linked">Link</SaveButton>
          </form>
        ) : (
          linked.length === 0 && <div className="empty small">Groups you link show their tasks here.</div>
        )}
      </div>

      <details className="card" style={{ marginTop: 12 }}>
        <summary className="disclosure">
          <Icon name="settings" /> Trip details
          <Icon name="chevron-right" className="chev" />
        </summary>
        <form action={saveTrip} className="disclosure-body form-grid">
          <input type="hidden" name="id" value={trip.id} />
          <label className="field full">
            Name
            <input type="text" name="name" defaultValue={trip.name} />
          </label>
          <label className="field full">
            Destination
            <input type="text" name="destination" defaultValue={trip.destination || ''} />
          </label>
          <label className="field">
            From
            <DateInput name="startDate" defaultValue={trip.startDate || ''} label="From" />
          </label>
          <label className="field">
            To
            <DateInput name="endDate" defaultValue={trip.endDate || ''} label="To" />
          </label>
          <div className="field full">
            Notes
            <NoteEditor name="notes" defaultValue={trip.notes || ''} rows={4} />
          </div>
          <SaveButton className="btn primary full" savedText="Trip saved">Save</SaveButton>
        </form>
        <form action={convertToTrip} className="disclosure-body" style={{ paddingTop: 0 }}>
          <input type="hidden" name="id" value={trip.id} />
          <button className="btn small ghost">Turn back into a plain group</button>
        </form>
      </details>
    </main>
  )
}
