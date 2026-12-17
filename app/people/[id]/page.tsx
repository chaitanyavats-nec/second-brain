import BulletText from '@/components/BulletText'
import Link from 'next/link'
import { SaveButton } from '@/components/TaskControls'
import { notFound } from 'next/navigation'
import { loadDb } from '@/lib/db'
import { addDays, daysBetween, nextOccurrence, prettyDate, relLabel, todayISO } from '@/lib/dates'
import { renderMarkdown } from '@/lib/markdown'
import { Icon, Ring, TaskRow, initials } from '@/components/ui'
import PersonNote from '@/components/PersonNote'
import EventFields from '@/components/EventFields'
import CopyText from '@/components/CopyText'
import { tasksAsText } from '@/lib/astext'
import { NoteEditor } from '@/components/Notes'
import GiftPlanner from '@/components/GiftPlanner'
import { addPersonLink, addTask, addToList, removeFromList, removePersonLink, deleteEvent, deletePerson, restoreVersion, saveEvent, saveRawMd, setGiftStage, setOwe, talkedToday, updatePerson } from '../../actions'
import { GiftStage } from '@/lib/types'

export const dynamic = 'force-dynamic'

const STAGES: GiftStage[] = ['idea', 'ordered', 'delivered', 'given']
const STAGE_LABEL: Record<GiftStage, string> = { idea: 'Idea', ordered: 'Ordered', delivered: 'Delivered', given: 'Given' }

export default async function PersonPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const db = await loadDb()
  const p = db.people.find((x) => x.id === id)
  if (!p) notFound()
  const today = todayISO()
  const since = p.lastTalked ? daysBetween(p.lastTalked, today) : null
  const events = db.events
    .filter((e) => e.personId === p.id)
    .map((e) => ({ e, on: nextOccurrence(e.date, e.yearly, today) }))
    .sort((a, b) => a.on.localeCompare(b.on))
  const nextEvent = events.find((x) => x.on >= today)
  const tasks = db.tasks.filter((t) => t.personId === p.id && t.status !== 'done')
  const allLists = [...new Set(db.people.flatMap((x) => x.lists || []))].sort()
  const first = p.name.split(' ')[0]
  const bdayLabel = p.birthday ? prettyDate(nextOccurrence(p.birthday.replace(/^--/, '2000-'), true, today), false) : null

  return (
    <main className="page">
      <Link href="/people" className="row small muted" style={{ marginBottom: 12 }}>
        <Icon name="chevron-left" /> People
      </Link>

      <div className="header">
        <span className="avatar lg">{initials(p.name)}</span>
        <div className="grow">
          <h1>{p.name}</h1>
          <p className="sub">
            {since === null ? 'No contact logged' : since === 0 ? 'Talked today' : `Talked ${since}d ago`}
            {bdayLabel ? ` · Birthday ${bdayLabel}` : ''}
          </p>
        </div>
        {p.contactGoalDays && (
          <div className="row small muted" title={`Goal: every ${p.contactGoalDays} days`}>
            <Ring value={Math.max(0, p.contactGoalDays - (since ?? p.contactGoalDays))} max={p.contactGoalDays} />
          </div>
        )}
      </div>

      <div className="chips" style={{ marginTop: 10 }} aria-label="Lists">
        {(p.lists || []).map((l) => (
          <form key={l} action={removeFromList}>
            <input type="hidden" name="id" value={p.id} />
            <input type="hidden" name="list" value={l} />
            <button className="chip on" aria-label={`Remove from ${l}`}>
              {l} <Icon name="x" />
            </button>
          </form>
        ))}
        <details className="add-list">
          <summary className="chip">
            <Icon name="plus" /> {(p.lists || []).length ? 'List' : 'Add to a list'}
          </summary>
          <form action={addToList} className="row add-list-form">
            <input type="hidden" name="id" value={p.id} />
            <input type="text" name="list" list="all-lists" placeholder="Family, Work, Close friends" required aria-label="List name" autoComplete="off" />
            <datalist id="all-lists">
              {allLists.filter((l) => !(p.lists || []).includes(l)).map((l) => (
                <option key={l} value={l} />
              ))}
            </datalist>
            <SaveButton className="btn primary small" savedText="Added">Add</SaveButton>
          </form>
        </details>
      </div>

      <div className="row" style={{ marginTop: 12 }}>
        <form action={talkedToday} className="grow">
          <input type="hidden" name="id" value={p.id} />
          {p.oweUpdate && <input type="hidden" name="clearOwe" value="1" />}
          <button className="btn block">
            <Icon name="message-circle" /> Talked today
          </button>
        </form>
        {p.phone && (
          <>
            <a className="btn" href={`tel:${p.phone}`} aria-label="Call">
              <Icon name="phone" />
            </a>
            <a className="btn" href={`https://wa.me/${p.phone.replace(/[^\d]/g, '')}`} target="_blank" rel="noreferrer" aria-label="WhatsApp">
              <Icon name="brand-whatsapp" />
            </a>
          </>
        )}
        {p.email && (
          <a className="btn" href={`mailto:${p.email}`} aria-label="Email">
            <Icon name="mail" />
          </a>
        )}
      </div>

      {p.oweUpdate ? (
        <div className="card pad" style={{ marginTop: 12, borderColor: 'var(--warn)' }}>
          <div className="row">
            <Icon name="send" />
            <div className="grow">
              <b>You owe an update</b>
              <div className="small muted">
                {p.oweUpdate.text} · {daysBetween(p.oweUpdate.since, today)}d
              </div>
            </div>
            <form action={setOwe}>
              <input type="hidden" name="id" value={p.id} />
              <input type="hidden" name="text" value="" />
              <button className="btn small">Done</button>
            </form>
          </div>
        </div>
      ) : (
        <details className="card" style={{ marginTop: 12 }}>
          <summary className="disclosure">
            <Icon name="send" /> Remind me to update {p.name.split(' ')[0]}
            <Icon name="chevron-right" className="chev" />
          </summary>
          <form action={setOwe} className="disclosure-body row">
            <input type="hidden" name="id" value={p.id} />
            <input type="text" name="text" placeholder="How the interview went" required aria-label="What to tell them" />
            <SaveButton className="btn primary" savedText="Added">Add</SaveButton>
          </form>
        </details>
      )}

      <h2>
        To do for {first}
        {tasks.length > 0 && <CopyText text={tasksAsText(`To do for ${first}`, tasks, today)} />}
      </h2>
      <div className="list">
        {tasks.map((t) => (
          <TaskRow key={t.id} task={t} today={today} />
        ))}
        <form action={addTask} className="item inline-add">
          <input type="hidden" name="personId" value={p.id} />
          <input type="hidden" name="back" value={`/people/${p.id}`} />
          <Icon name="plus" className="faint" />
          <input type="text" name="title" placeholder={`Send ${first} the photos`} required aria-label="New task" />
          <input type="date" name="planned" aria-label="When" className="inline-date" />
          <SaveButton className="btn small primary" savedText="Added">Add</SaveButton>
        </form>
      </div>

      <h2>Links</h2>
      <div className="list">
        {(p.links || []).map((l) => (
          <div key={l.id} className="item">
            <Icon name="link" className="faint" />
            <a href={l.url} target="_blank" rel="noreferrer" className="title">
              <div className="truncate">{l.label}</div>
              <div className="small faint truncate">{l.url.replace(/^https?:\/\//, '')}</div>
            </a>
            <form action={removePersonLink}>
              <input type="hidden" name="id" value={p.id} />
              <input type="hidden" name="linkId" value={l.id} />
              <button className="icon-btn" aria-label={`Remove ${l.label}`}>
                <Icon name="x" />
              </button>
            </form>
          </div>
        ))}
        <form action={addPersonLink} className="item inline-add">
          <input type="hidden" name="id" value={p.id} />
          <Icon name="plus" className="faint" />
          <BulletText name="url" rows={1} placeholder="Links, one per line" required aria-label="Links" inputMode="url" />
          <input type="text" name="label" placeholder="Label" aria-label="Label" className="inline-label" />
          <SaveButton className="btn small primary" savedText="Added">Add</SaveButton>
        </form>
      </div>

      <div style={{ marginTop: 12 }}>
        <PersonNote personId={p.id} name={p.name} />
      </div>

      <h2>
        Events and gifts
        {nextEvent && <span className="count">Next: {relLabel(nextEvent.on, today)}</span>}
      </h2>
      <div className="list">
        {events.length === 0 && <div className="empty">No events yet. Add a birthday below.</div>}
        {events.map(({ e, on }) => (
          <div key={e.id} className="item" style={{ alignItems: 'flex-start' }}>
            <Icon name={e.gift ? 'gift' : /birthday/i.test(e.title) ? 'cake' : 'calendar-event'} />
            <div className="grow">
              <div className="row">
                <span className="grow truncate">{e.title}</span>
                <span className="tag neutral">{relLabel(on, today)}</span>
              </div>
              {e.gift ? (
                <>
                  <div className="small muted" style={{ margin: '2px 0 6px' }}>
                    {e.gift.idea} · order by {relLabel(addDays(on, -e.leadDays), today)}
                  </div>
                  <div className="chips">
                    {STAGES.map((st) => (
                      <form key={st} action={setGiftStage}>
                        <input type="hidden" name="id" value={e.id} />
                        <input type="hidden" name="stage" value={st} />
                        <button className={`chip ${e.gift!.stage === st ? 'on' : ''}`}>{STAGE_LABEL[st]}</button>
                      </form>
                    ))}
                  </div>
                </>
              ) : null}
              {(e.steps || []).length > 0 && (
                <ul className="step-list">
                  {[...(e.steps || [])]
                    .sort((a, b) => b.daysBefore - a.daysBefore)
                    .map((st) => {
                      const t = db.tasks.find((x) => x.stepKey === `${e.id}:${st.id}:${on}`)
                      const done = t?.status === 'done'
                      return (
                        <li key={st.id} className={done ? 'done' : ''}>
                          <Icon name={done ? 'circle-check' : st.time ? 'bell' : 'circle'} />
                          {st.title} · {relLabel(addDays(on, -st.daysBefore), today)}
                          {st.time ? ` ${st.time}` : ''}
                        </li>
                      )
                    })}
                </ul>
              )}
              {!e.gift && !(e.steps || []).length && <div className="small muted">No gift or steps yet. Edit to add some.</div>}
              <details style={{ marginTop: 6 }}>
                <summary className="small muted">Edit</summary>
                <form action={saveEvent} className="form-grid" style={{ marginTop: 8 }}>
                  <input type="hidden" name="id" value={e.id} />
                  <input type="hidden" name="personId" value={p.id} />
                  <label className="field full">
                    Title
                    <input type="text" name="title" defaultValue={e.title} />
                  </label>
                  <label className="field">
                    Date
                    <input type="date" name="date" defaultValue={on} />
                  </label>
                  <label className="row small">
                    <input type="checkbox" name="yearly" defaultChecked={e.yearly} /> Every year
                  </label>
                  <EventFields title={e.title} gift={e.gift} leadDays={e.leadDays} steps={e.steps || []} />
                  <SaveButton className="btn primary" savedText="Saved">Save</SaveButton>
                </form>
                <form action={deleteEvent} style={{ marginTop: 6 }}>
                  <input type="hidden" name="id" value={e.id} />
                  <button className="btn small ghost danger">Delete event</button>
                </form>
              </details>
            </div>
          </div>
        ))}
      </div>
      <details className="card" style={{ marginTop: 10 }}>
        <summary className="disclosure">
          <Icon name="plus" /> Add event
          <Icon name="chevron-right" className="chev" />
        </summary>
        <form action={saveEvent} className="disclosure-body form-grid">
          <input type="hidden" name="personId" value={p.id} />
          <label className="field full">
            Title
            <input type="text" name="title" placeholder={`${p.name}'s birthday`} required />
          </label>
          <label className="field">
            Date
            <input type="date" name="date" required />
          </label>
          <label className="row small">
            <input type="checkbox" name="yearly" defaultChecked /> Every year
          </label>
          <EventFields title={events.some(({ e }) => /birthday/i.test(e.title)) ? '' : 'birthday'} />
          <SaveButton className="btn primary" savedText="Added">Add</SaveButton>
        </form>
      </details>

      <details className="card" style={{ marginTop: 10 }}>
        <summary className="disclosure">
          <Icon name="sparkles" /> Plan a gift
          <Icon name="chevron-right" className="chev" />
        </summary>
        <div className="disclosure-body">
          <GiftPlanner personId={p.id} defaultOccasion={nextEvent?.e.title || ''} />
        </div>
      </details>

      <h2>
        {p.name.split(' ')[0]}&apos;s file
        <a className="count" href={`/api/people/${p.id}/md`} aria-label="Download markdown">
          <Icon name="download" />
        </a>
      </h2>
      <div className="card pad md" dangerouslySetInnerHTML={{ __html: renderMarkdown(p.notesMd) }} />

      <details className="card" style={{ marginTop: 10 }}>
        <summary className="disclosure">
          <Icon name="edit" /> Edit the markdown
          <Icon name="chevron-right" className="chev" />
        </summary>
        <form action={saveRawMd} className="disclosure-body stack">
          <input type="hidden" name="id" value={p.id} />
          <NoteEditor name="md" defaultValue={p.notesMd} rows={16} />
          <SaveButton className="btn primary" savedText="Saved">Save file</SaveButton>
        </form>
      </details>

      {p.noteVersions.length > 0 && (
        <details className="card" style={{ marginTop: 10 }}>
          <summary className="disclosure">
            <Icon name="history" /> Earlier versions ({p.noteVersions.length})
            <Icon name="chevron-right" className="chev" />
          </summary>
          <div className="disclosure-body list">
            {p.noteVersions.slice(0, 10).map((v) => (
              <form key={v.at} action={restoreVersion} className="item">
                <input type="hidden" name="id" value={p.id} />
                <input type="hidden" name="at" value={v.at} />
                <span className="title small">{new Date(v.at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</span>
                <button className="btn small">Restore</button>
              </form>
            ))}
          </div>
        </details>
      )}

      <details className="card" style={{ marginTop: 10 }}>
        <summary className="disclosure">
          <Icon name="settings" /> Details
          <Icon name="chevron-right" className="chev" />
        </summary>
        <form action={updatePerson} className="disclosure-body form-grid">
          <input type="hidden" name="id" value={p.id} />
          <label className="field full">
            Name
            <input type="text" name="name" defaultValue={p.name} />
          </label>
          <label className="field full">
            Nicknames (comma separated)
            <input type="text" name="aliases" defaultValue={p.aliases.join(', ')} />
          </label>
          <label className="field">
            Birthday
            <input type="text" name="birthday" defaultValue={p.birthday?.replace(/^--/, '') || ''} placeholder="1998-03-14 or 03-14" />
          </label>
          <label className="field">
            Phone
            <input type="text" name="phone" defaultValue={p.phone || ''} inputMode="tel" />
          </label>
          <label className="field full">
            Email
            <input type="text" name="email" defaultValue={p.email || ''} inputMode="email" />
          </label>
          <label className="field full">
            Reach out every (days)
            <input type="number" name="contactGoalDays" defaultValue={p.contactGoalDays || ''} min={0} placeholder="7" />
          </label>
          <SaveButton className="btn primary full" savedText="Saved">Save details</SaveButton>
        </form>
        <form action={deletePerson} className="disclosure-body" style={{ paddingTop: 0 }}>
          <input type="hidden" name="id" value={p.id} />
          <label className="row small muted" style={{ marginBottom: 8 }}>
            <input type="checkbox" required /> Yes, delete {p.name} and their file
          </label>
          <button className="btn small danger">Delete {p.name}</button>
        </form>
      </details>
    </main>
  )
}
