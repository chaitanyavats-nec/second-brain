import Link from 'next/link'
import { SaveButton } from '@/components/TaskControls'
import { loadDb } from '@/lib/db'
import { relLabel, todayISO } from '@/lib/dates'
import QuickAdd from '@/components/QuickAdd'
import { Icon, SectionTitle } from '@/components/ui'
import { QUICK_TYPES } from '@/lib/quicktypes'
import { addIdea, addTask, quickNote, saveEvent, saveHabit } from '../actions'
import { DB } from '@/lib/types'

export const dynamic = 'force-dynamic'

type QType = (typeof QUICK_TYPES)[number]['type']

export default async function AddPage({ searchParams }: { searchParams: Promise<{ type?: string; person?: string }> }) {
  const { type, person } = await searchParams
  const db = await loadDb()
  const today = todayISO()
  const inbox = db.captures.filter((c) => c.status === 'inbox')
  const current = QUICK_TYPES.find((q) => q.type === type)

  return (
    <main className="page">
      <h1>{current ? current.label : 'Quick add'}</h1>
      <p className="sub">{current ? 'Or type anything in the box below the form.' : 'Type anything. It gets split into tasks, people notes, events and habits.'}</p>

      <div className="chips scroll" style={{ marginTop: 12 }} aria-label="What to add">
        <Link href="/add" className={`chip ${!current ? 'on' : ''}`}>
          <Icon name="sparkles" /> Anything
        </Link>
        {QUICK_TYPES.map((q) => (
          <Link key={q.type} href={`/add?type=${q.type}`} className={`chip ${q.type === type ? 'on' : ''}`}>
            <Icon name={q.icon} /> {q.label}
          </Link>
        ))}
      </div>

      <div style={{ marginTop: 14 }}>{current ? <TypedForm type={current.type} db={db} today={today} person={person} /> : <QuickAdd autoFocus />}</div>

      {current && (
        <details className="card" style={{ marginTop: 14 }}>
          <summary className="disclosure">
            <Icon name="sparkles" /> Type it instead
            <Icon name="chevron-right" className="chev" />
          </summary>
          <div className="disclosure-body">
            <QuickAdd />
          </div>
        </details>
      )}

      {inbox.length > 0 && (
        <>
          <SectionTitle count={inbox.length}>Inbox from your phone</SectionTitle>
          <div className="stack">
            {inbox.map((c) => (
              <div key={c.id} className="card pad">
                <p className="small faint" style={{ margin: '0 0 6px' }}>
                  {relLabel(c.createdAt.slice(0, 10), today)} · {c.source === 'shortcut' ? 'Back Tap' : 'App'}
                </p>
                <QuickAdd captureId={c.id} initialText={c.text} initialItems={c.parsed} />
              </div>
            ))}
          </div>
        </>
      )}

      {!current && (
        <>
          <SectionTitle>Things you can type</SectionTitle>
          <div className="list">
            {[
              ['Send deck to client by Friday', 'Task with a deadline'],
              ['Riya hates coriander, wants a film camera', 'Two notes in her file'],
              ["Arjun's bday 14 Mar, order a grinder", 'Birthday + gift reminder'],
              ['Gym 3x a week', 'Habit'],
              ['Call Mom every Sunday', 'Contact goal'],
              ['Tell Meera how the trip went', 'Owe an update'],
              ['Talked to Riya, she got the job', 'Last talked + news'],
              ['Idea: fretboard trainer app', 'Parked in Brain'],
            ].map(([ex, what]) => (
              <div className="item" key={ex}>
                <div className="title">
                  <div>{ex}</div>
                  <div className="small muted">{what}</div>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </main>
  )
}

function PersonSelect({ db, name = 'personId', person, optional = false }: { db: DB; name?: string; person?: string; optional?: boolean }) {
  const people = [...db.people].sort((a, b) => a.name.localeCompare(b.name))
  return (
    <select name={name} defaultValue={person || ''} required={!optional && people.length > 0}>
      <option value="">{optional ? 'No one' : people.length ? 'Pick someone' : 'No people yet'}</option>
      {people.map((p) => (
        <option key={p.id} value={p.id}>
          {p.name}
        </option>
      ))}
    </select>
  )
}

function GroupSelect({ db }: { db: DB }) {
  return (
    <select name="projectId" defaultValue="">
      <option value="">No group</option>
      {db.projects
        .filter((p) => !p.archived)
        .map((p) => (
          <option key={p.id} value={p.id}>
            {p.parentId ? `${db.projects.find((x) => x.id === p.parentId)?.name ?? ''} › ${p.name}` : p.name}
          </option>
        ))}
    </select>
  )
}

function TypedForm({ type, db, today, person }: { type: QType; db: DB; today: string; person?: string }) {
  if (type === 'note')
    return (
      <form action={quickNote} className="card pad form-grid">
        <label className="field full">
          About
          <PersonSelect db={db} person={person} optional />
        </label>
        <label className="field full">
          Or someone new
          <input type="text" name="newName" placeholder="Name" />
        </label>
        <label className="field full">
          What you learned
          <textarea name="text" required rows={3} placeholder="Hates coriander, starting a new job in March" autoFocus />
        </label>
        <label className="row small full">
          <input type="checkbox" name="talked" /> We talked today
        </label>
        <SaveButton className="btn primary full" savedText="Saved">Save to their file</SaveButton>
      </form>
    )

  if (type === 'task' || type === 'reminder') {
    const reminder = type === 'reminder'
    return (
      <form action={addTask} className="card pad form-grid">
        {reminder && <input type="hidden" name="reminder" value="1" />}
        <input type="hidden" name="back" value={reminder ? '/plan' : '/plan?view=tasks'} />
        <label className="field full">
          {reminder ? 'Remind me to' : 'Task'}
          <input type="text" name="title" required autoFocus placeholder={reminder ? 'Call the bank' : 'Send deck to client'} />
        </label>
        <label className="field">
          {reminder ? 'Day' : 'Due'}
          <input type="date" name={reminder ? 'planned' : 'due'} defaultValue={reminder ? today : ''} required={reminder} />
        </label>
        <label className="field">
          {reminder ? 'Time' : 'Plan for'}
          {reminder ? <input type="time" name="time" defaultValue="09:00" required /> : <input type="date" name="planned" />}
        </label>
        <label className="field">
          Area
          <select name="area" defaultValue="personal">
            <option value="personal">Personal</option>
            <option value="work">Work</option>
          </select>
        </label>
        <label className="field">
          Group
          <GroupSelect db={db} />
        </label>
        <label className="field full">
          For someone
          <PersonSelect db={db} person={person} optional />
        </label>
        {!reminder && (
          <label className="field full">
            Links, one per line
            <textarea name="links" rows={2} inputMode="url" placeholder="Optional" />
          </label>
        )}
        <label className="field full">
          Notes
          <textarea name="notes" rows={2} placeholder="Optional" />
        </label>
        <button className="btn primary full">{reminder ? 'Set reminder' : 'Add task'}</button>
      </form>
    )
  }

  if (type === 'event')
    return (
      <form action={saveEvent} className="card pad form-grid">
        <input type="hidden" name="back" value={person ? `/people/${person}` : '/plan'} />
        <label className="field full">
          Whose
          <PersonSelect db={db} person={person} optional />
        </label>
        <label className="field full">
          What
          <input type="text" name="title" required placeholder="Birthday, anniversary, housewarming" autoFocus />
        </label>
        <label className="field">
          Date
          <input type="date" name="date" required />
        </label>
        <label className="field">
          Order gift days before
          <input type="number" name="leadDays" defaultValue={7} min={0} />
        </label>
        <label className="field full">
          Gift idea
          <input type="text" name="giftIdea" placeholder="Optional" />
        </label>
        <label className="row small full">
          <input type="checkbox" name="yearly" defaultChecked /> Every year
        </label>
        <SaveButton className="btn primary full" savedText="Saved">Save</SaveButton>
      </form>
    )

  if (type === 'habit')
    return (
      <form action={saveHabit} className="card pad form-grid">
        <input type="hidden" name="back" value="/plan?view=habits" />
        <label className="field full">
          Habit
          <input type="text" name="name" required placeholder="Read 10 pages" autoFocus />
        </label>
        <label className="field">
          How often
          <select name="kind" defaultValue="daily">
            <option value="daily">Every day</option>
            <option value="weekly">Times a week</option>
          </select>
        </label>
        <label className="field">
          Times a week
          <input type="number" name="times" min={1} max={7} defaultValue={3} />
        </label>
        <label className="field full">
          Nudge me at
          <input type="time" name="nudgeTime" />
        </label>
        <SaveButton className="btn primary full" savedText="Saved">Start habit</SaveButton>
      </form>
    )

  return (
    <form action={addIdea} className="card pad form-grid">
      <input type="hidden" name="back" value="/brain" />
      <label className="field full">
        Idea
        <textarea name="text" required rows={3} placeholder="Fretboard trainer app" autoFocus />
      </label>
      <div className="full chips">
        <label className="chip">
          <input type="radio" name="kind" value="idea" defaultChecked className="sr-only" /> Idea
        </label>
        <label className="chip">
          <input type="radio" name="kind" value="note" className="sr-only" /> Note
        </label>
      </div>
      <SaveButton className="btn primary full" savedText="Saved">Park it</SaveButton>
    </form>
  )
}
