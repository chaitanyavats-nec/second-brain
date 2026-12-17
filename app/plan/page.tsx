import BulletText from '@/components/BulletText'
import Link from 'next/link'
import { loadDb } from '@/lib/db'
import { addDays, daysBetween, monthKey, prettyDate, relLabel, startOfWeek, todayISO, weekdayShort } from '@/lib/dates'
import { agendaFor, dayLoad, habitActiveToday, habitCount, habitDueOn, habitGoal, habitStreak, logStatus, scheduleLabel, weekDoneCount } from '@/lib/logic'
import HabitForm from '@/components/HabitForm'
import CopyText from '@/components/CopyText'
import { groupAsText, tasksAsText } from '@/lib/astext'
import { DB, Habit, Project, shadeOf, taskGroupIds, taskLinks } from '@/lib/types'
import { DateInput, SaveButton } from '@/components/TaskControls'
import { GroupPicker, PersonPicker } from '@/components/Pickers'
import { NoteEditor } from '@/components/Notes'
import TaskNotes from '@/components/TaskNotes'
import { groupOptions, personOptions } from '@/lib/options'
import { HabitButton, Icon, TaskRow } from '@/components/ui'
import { convertToTrip, addTask, addTaskGroup, clearDone, moveTask, archiveHabit, archiveProject, completeHabitGroup, undoHabitStep, saveProject, toggleHabit, updateTask, deleteTask } from '../actions'

export const dynamic = 'force-dynamic'

type SP = { view?: string; d?: string; mode?: string; f?: string }

export default async function PlanPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams
  const view = sp.view === 'tasks' || sp.view === 'habits' ? sp.view : 'agenda'
  const db = await loadDb()
  const today = todayISO()
  return (
    <main className="page">
      <div className="header">
        <h1 className="grow">Plan</h1>
        {view === 'agenda' && (
          <Link
            href={sp.mode === 'month' ? `/plan?d=${sp.d || today}` : `/plan?mode=month&d=${sp.d || today}`}
            className="icon-btn"
            aria-label={sp.mode === 'month' ? 'Week view' : 'Month view'}
          >
            <Icon name={sp.mode === 'month' ? 'calendar-week' : 'calendar-month'} />
          </Link>
        )}
      </div>
      <nav className="segment" aria-label="Plan views">
        <Link href="/plan" className={view === 'agenda' ? 'on' : ''}>
          Agenda
        </Link>
        <Link href="/plan?view=tasks" className={view === 'tasks' ? 'on' : ''}>
          Tasks
        </Link>
        <Link href="/plan?view=habits" className={view === 'habits' ? 'on' : ''}>
          Habits
        </Link>
      </nav>
      {view === 'agenda' && (sp.mode === 'month' ? <Month db={db} today={today} d={sp.d || today} /> : <Agenda db={db} today={today} d={sp.d || today} />)}
      {view === 'tasks' && <Tasks db={db} today={today} filter={sp.f || 'open'} />}
      {view === 'habits' && <Habits db={db} today={today} />}
    </main>
  )
}

// ---------------- Agenda ----------------

function Agenda({ db, today, d }: { db: DB; today: string; d: string }) {
  const start = startOfWeek(d)
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i))
  const items = agendaFor(db, d, today)
  const habits = db.habits.filter((h) => !h.archived && (d === today ? habitActiveToday(db, h, d) : habitDueOn(h, d)))
  return (
    <>
      <div className="row" style={{ margin: '12px 0 6px' }}>
        <Link href={`/plan?d=${addDays(start, -7)}`} className="icon-btn" aria-label="Previous week">
          <Icon name="chevron-left" />
        </Link>
        <span className="grow small muted" style={{ textAlign: 'center' }}>
          {prettyDate(start, false)} to {prettyDate(addDays(start, 6), false)}
        </span>
        <Link href={`/plan?d=${addDays(start, 7)}`} className="icon-btn" aria-label="Next week">
          <Icon name="chevron-right" />
        </Link>
      </div>
      <div className="week">
        {days.map((day) => {
          const load = dayLoad(db, day, today)
          return (
            <Link key={day} href={`/plan?d=${day}`} className={`${day === d ? 'on' : ''} ${day === today ? 'today' : ''}`}>
              {weekdayShort(day).slice(0, 1)}
              <span className="d">{Number(day.slice(8))}</span>
              <span className="dots">{'•'.repeat(Math.min(load, 4))}</span>
            </Link>
          )
        })}
      </div>
      {d !== today && (
        <div style={{ textAlign: 'center', marginTop: 8 }}>
          <Link href="/plan" className="small" style={{ color: 'var(--accent)' }}>
            Back to today
          </Link>
        </div>
      )}

      {habits.length > 0 && d <= today && (
        <>
          <h2>
            Habits <span className="count">{habits.filter((h) => logStatus(db, h.id, d) === 'done').length} of {habits.length}</span>
          </h2>
          <div className="card pad">
            <div className="habits">
              {habits.map((h) => (
                <HabitButton key={h.id} habit={h} date={d} done={logStatus(db, h.id, d) === 'done'} count={habitCount(db, h, d)} atRisk={d === today && habitStreak(db, h, today).atRisk} />
              ))}
            </div>
          </div>
        </>
      )}

      <h2>{d === today ? 'Today' : prettyDate(d)}</h2>
      <div className="list">
        {items.length === 0 && <div className="empty">Nothing planned for this day.</div>}
        {items.map((a, i) => {
          if (a.type === 'task') return <TaskRow key={a.task.id} task={a.task} today={today} />
          if (a.type === 'cal')
            return (
              <div key={a.id + i} className="item bar cal">
                <span className="small muted" style={{ width: 44 }}>
                  {a.time || 'All day'}
                </span>
                <span className="title truncate">{a.title}</span>
                {a.calendar && <span className="tag neutral">{a.calendar}</span>}
              </div>
            )
          return (
            <Link key={a.id + a.type} href={a.personId ? `/people/${a.personId}` : '/people'} className="item bar people">
              <Icon name={a.type === 'order' ? 'shopping-cart' : 'cake'} />
              <span className="title truncate">{a.title}</span>
            </Link>
          )
        })}
      </div>

      {d === today && (() => {
        const shown = new Set(items.flatMap((a) => (a.type === 'task' ? [a.task.id] : [])))
        const rest = db.tasks
          .filter((t) => t.status !== 'done' && !shown.has(t.id))
          .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) || (a.due || a.planned || '9999').localeCompare(b.due || b.planned || '9999'))
        if (!rest.length) return null
        return (
          <>
            <h2>
              Other open tasks
              <Link href="/plan?view=tasks" className="count">
                {rest.length} <Icon name="chevron-right" />
              </Link>
            </h2>
            <div className="list">
              {rest.slice(0, 8).map((t) => (
                <TaskRow key={t.id} task={t} today={today} showPlan />
              ))}
              {rest.length > 8 && (
                <Link href="/plan?view=tasks" className="item small muted" style={{ justifyContent: 'center' }}>
                  See all {rest.length} tasks
                </Link>
              )}
            </div>
          </>
        )
      })()}

      <details className="card" style={{ marginTop: 12 }}>
        <summary className="disclosure">
          <Icon name="plus" /> Add a task for {relLabel(d, today).toLowerCase() === 'today' ? 'today' : prettyDate(d, false)}
          <Icon name="chevron-right" className="chev" />
        </summary>
        <form action={addTask} className="disclosure-body form-grid">
          <input type="hidden" name="planned" value={d} />
          <label className="field full">
            Task
            <input type="text" name="title" required />
          </label>
          <label className="field">
            Area
            <select name="area" defaultValue="personal">
              <option value="personal">Personal</option>
              <option value="work">Work</option>
            </select>
          </label>
          <label className="field">
            Time (optional)
            <input type="time" name="time" />
          </label>
          <SaveButton className="btn primary full" savedText="Added">Add</SaveButton>
        </form>
      </details>
      {db.settings.lastSync && <p className="small faint" style={{ textAlign: 'center' }}>Calendar synced {relLabel(db.settings.lastSync.slice(0, 10), today).toLowerCase()}</p>}
    </>
  )
}

// ---------------- Month ----------------

function Month({ db, today, d }: { db: DB; today: string; d: string }) {
  const first = `${monthKey(d)}-01`
  const gridStart = startOfWeek(first)
  const cells = Array.from({ length: 42 }, (_, i) => addDays(gridStart, i))
  const prevMonth = addDays(first, -1).slice(0, 7) + '-01'
  const nextMonth = addDays(first, 32).slice(0, 7) + '-01'
  const habits = db.habits.filter((h) => !h.archived)
  return (
    <>
      <div className="row" style={{ margin: '12px 0 8px' }}>
        <Link href={`/plan?mode=month&d=${prevMonth}`} className="icon-btn" aria-label="Previous month">
          <Icon name="chevron-left" />
        </Link>
        <b className="grow" style={{ textAlign: 'center' }}>
          {new Date(first + 'T00:00:00Z').toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' })}
        </b>
        <Link href={`/plan?mode=month&d=${nextMonth}`} className="icon-btn" aria-label="Next month">
          <Icon name="chevron-right" />
        </Link>
      </div>
      <div className="month">
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((x, i) => (
          <span key={i} className="dow">
            {x}
          </span>
        ))}
        {cells.map((c) => {
          const load = dayLoad(db, c, today)
          const lvl = load >= 5 ? 'l3' : load >= 3 ? 'l2' : load >= 1 ? 'l1' : ''
          return (
            <Link key={c} href={`/plan?d=${c}`} className={`${lvl} ${c === today ? 'today' : ''} ${monthKey(c) !== monthKey(d) ? 'out' : ''}`}>
              {Number(c.slice(8))}
            </Link>
          )
        })}
      </div>
      <p className="small muted" style={{ textAlign: 'center' }}>
        Darker days are busier. Tap a day to open it.
      </p>
      {habits.length > 0 && (
        <>
          <h2>Habits this month</h2>
          <div className="list">
            {habits.map((h) => {
              const days = cells.filter((c) => monthKey(c) === monthKey(d) && c <= today && habitDueOn(h, c))
              const done = days.filter((c) => logStatus(db, h.id, c) === 'done').length
              return (
                <div key={h.id} className="item">
                  <Icon name={h.icon} />
                  <span className="title truncate">{h.name}</span>
                  <span className="small muted">
                    {done}/{days.length}
                  </span>
                </div>
              )
            })}
          </div>
        </>
      )}
    </>
  )
}

// ---------------- Tasks ----------------

const FILTERS: [string, string][] = [
  ['open', 'All open'],
  ['groups', 'Groups'],
  ['starred', 'Starred'],
  ['work', 'Work'],
  ['personal', 'Personal'],
  ['waiting', 'Waiting on'],
  ['done', 'Done'],
]

function Tasks({ db, today, filter }: { db: DB; today: string; filter: string }) {
  let tasks = db.tasks
  if (filter === 'done') tasks = tasks.filter((t) => t.status === 'done').sort((a, b) => (b.doneAt || '').localeCompare(a.doneAt || '')).slice(0, 50)
  else {
    tasks = tasks.filter((t) => t.status !== 'done')
    if (filter === 'work' || filter === 'personal') tasks = tasks.filter((t) => t.area === filter)
    if (filter === 'waiting') tasks = tasks.filter((t) => t.status === 'waiting')
    if (filter === 'starred') tasks = tasks.filter((t) => t.pinned)
    tasks = tasks.sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) || (a.due || a.planned || '9999').localeCompare(b.due || b.planned || '9999'))
  }
  const weekStart = startOfWeek(today)
  const doneThisWeek = db.tasks.filter((t) => t.doneAt && t.doneAt.slice(0, 10) >= weekStart).length
  const overdue = db.tasks.filter((t) => t.status !== 'done' && ((t.due && t.due < today) || (t.planned && t.planned < today))).length
  const projects = db.projects.filter((p) => !p.archived)

  return (
    <>
      <div className="stat-grid" style={{ marginTop: 12 }}>
        <div className="stat">
          <b>{doneThisWeek}</b>
          <span>Done this week</span>
        </div>
        <div className="stat">
          <b style={{ color: overdue ? 'var(--danger)' : undefined }}>{overdue}</b>
          <span>Overdue</span>
        </div>
      </div>

      <div className="chips scroll" style={{ marginTop: 12 }}>
        {FILTERS.map(([k, label]) => (
          <Link key={k} href={`/plan?view=tasks&f=${k}`} className={`chip ${filter === k ? 'on' : ''}`}>
            {label}
          </Link>
        ))}
      </div>

      {filter !== 'groups' && tasks.length > 0 && (
        <div className="row" style={{ justifyContent: 'flex-end', marginTop: 8 }}>
          <CopyText text={tasksAsText(FILTERS.find(([k]) => k === filter)?.[1] || 'Tasks', tasks, today)} label="Copy list" />
        </div>
      )}
      {filter === 'groups' && <Groups db={db} today={today} />}
      {filter !== 'groups' && (
      <div className="list" style={{ marginTop: 12 }}>
        {tasks.length === 0 && <div className="empty">Nothing here.</div>}
        {tasks.map((t) => (
          <TaskRow key={t.id} task={t} today={today} showPlan />
        ))}
      </div>
      )}

      <details className="card" style={{ marginTop: 12 }}>
        <summary className="disclosure">
          <Icon name="plus" /> New task
          <Icon name="chevron-right" className="chev" />
        </summary>
        <form action={addTask} className="disclosure-body form-grid">
          <label className="field full">
            Task
            <input type="text" name="title" required />
          </label>
          <label className="field">
            Area
            <select name="area" defaultValue={filter === 'work' ? 'work' : 'personal'}>
              <option value="personal">Personal</option>
              <option value="work">Work</option>
            </select>
          </label>
          <label className="field">
            Due
            <DateInput name="due" label="Due" />
          </label>
          <label className="field">
            Plan for
            <DateInput name="planned" label="Plan for" />
          </label>
          <label className="field">
            Waiting on
            <input type="text" name="waitingOn" placeholder="Client" />
          </label>
          <div className="field full">
            Groups
            <GroupPicker options={groupOptions(db)} />
          </div>
          <label className="field full">
            For someone
            <PersonPicker options={personOptions(db)} />
          </label>
          <label className="field full">
            Links, one per line
            <BulletText name="links" rows={2} inputMode="url" placeholder="One link per line" />
          </label>
          <SaveButton className="btn primary full" savedText="Task added">Add task</SaveButton>
        </form>
      </details>

      <h2>Where I left off</h2>
      <div className="stack">
        {projects.map((p) => {
          const stale = daysBetween(p.updatedAt.slice(0, 10), today)
          const open = db.tasks.filter((t) => taskGroupIds(t).includes(p.id) && t.status !== 'done').length
          return (
            <details key={p.id} className="card">
              <summary className="disclosure" style={{ alignItems: 'flex-start' }}>
                <span className={`dot-mark ${p.area}`} style={{ marginTop: 5 }} />
                <div className="grow">
                  <div className="row">
                    <b className="grow truncate">{p.name}</b>
                    <span className={`tag ${stale > 7 ? 'warn' : 'neutral'}`}>{stale === 0 ? 'Today' : `${stale}d ago`}</span>
                  </div>
                  <div className="small muted">Last: {p.lastStep || 'nothing noted'}</div>
                  <div className="small">Next: {p.nextStep || 'decide the next step'}</div>
                  {open > 0 && <div className="small faint">{open} open task{open > 1 ? 's' : ''}</div>}
                </div>
              </summary>
              <form action={saveProject} className="disclosure-body form-grid">
                <input type="hidden" name="id" value={p.id} />
                <label className="field full">
                  Name
                  <input type="text" name="name" defaultValue={p.name} />
                </label>
                <label className="field full">
                  What I just did
                  <input type="text" name="lastStep" defaultValue={p.lastStep} />
                </label>
                <label className="field full">
                  Next step
                  <input type="text" name="nextStep" defaultValue={p.nextStep} />
                </label>
                <label className="field">
                  Area
                  <select name="area" defaultValue={p.area}>
                    <option value="work">Work</option>
                    <option value="personal">Personal</option>
                  </select>
                </label>
                <SaveButton className="btn primary" savedText="Saved">Save</SaveButton>
                <button className="btn ghost full" formAction={archiveProject}>
                  Archive project
                </button>
              </form>
            </details>
          )
        })}
        <details className="card">
          <summary className="disclosure">
            <Icon name="plus" /> New project
            <Icon name="chevron-right" className="chev" />
          </summary>
          <form action={saveProject} className="disclosure-body form-grid">
            <label className="field full">
              Name
              <input type="text" name="name" required />
            </label>
            <label className="field full">
              Where you left off
              <input type="text" name="lastStep" />
            </label>
            <label className="field full">
              Next step
              <input type="text" name="nextStep" />
            </label>
            <label className="field">
              Area
              <select name="area" defaultValue="work">
                <option value="work">Work</option>
                <option value="personal">Personal</option>
              </select>
            </label>
            <SaveButton className="btn primary" savedText="Added">Add</SaveButton>
          </form>
        </details>
      </div>
    </>
  )
}

// ---------------- Task groups ----------------

function groupLabel(db: DB, g: Project) {
  const parent = g.parentId ? db.projects.find((x) => x.id === g.parentId) : undefined
  return parent ? `${parent.name} › ${g.name}` : g.name
}

function Groups({ db, today }: { db: DB; today: string }) {
  const groups = db.projects.filter((p) => !p.archived)
  const live = new Set(groups.map((g) => g.id)) // tasks in archived or deleted groups fall back to No group
  const homes = (t: Parameters<typeof taskGroupIds>[0]) => {
    const g = taskGroupIds(t).filter((id) => live.has(id))
    return g.length ? g : ['']
  }
  const top = groups.filter((g) => !g.parentId || !live.has(g.parentId))
  const subsOf = (id: string) => groups.filter((g) => g.parentId === id)

  const TaskList = ({ groupId }: { groupId: string }) => (
    <>
      {db.tasks
        .filter((t) => homes(t).includes(groupId) && t.status !== 'done')
        .map((t) => (
          <details key={t.id}>
            <summary>
              <TaskRow task={t} today={today} showPlan />
            </summary>
            <form action={moveTask} className="stack" style={{ padding: '0 12px 12px' }}>
              <input type="hidden" name="id" value={t.id} />
              <span className="small muted">In groups</span>
              <GroupPicker options={groupOptions(db)} selected={taskGroupIds(t)} />
              <SaveButton className="btn small" savedText="Groups updated">Update groups</SaveButton>
            </form>
          </details>
        ))}
    </>
  )

  const AddRow = ({ g }: { g: { id: string; name: string; area: string } }) => (
    <form action={addTask} className="item inline-add">
      <input type="hidden" name="projectId" value={g.id} />
      <input type="hidden" name="area" value={g.area === 'work' ? 'work' : 'personal'} />
      <Icon name="plus" className="faint" />
      <input type="text" name="title" placeholder={`Add to ${g.name.toLowerCase()}`} required aria-label={`New task in ${g.name}`} />
      <SaveButton className="btn small primary" savedText="Added">Add</SaveButton>
    </form>
  )

  const counts = (ids: string[]) => {
    const all = db.tasks.filter((t) => homes(t).some((h) => ids.includes(h)))
    return { all: all.length, done: all.filter((t) => t.status === 'done').length }
  }

  const ungrouped = db.tasks.filter((t) => homes(t)[0] === '')

  return (
    <div className="stack" style={{ marginTop: 12 }}>
      {top.map((g) => {
        const subs = subsOf(g.id)
        const c = counts([g.id, ...subs.map((x) => x.id)])
        return (
          <section key={g.id} className="list">
            <div className="group-head">
              {g.kind === 'trip' ? <Icon name="plane" className="faint" /> : <span className={`dot-mark gshade g${shadeOf(g.id)}`} />}
              <b className="truncate">{g.name}</b>
              <span className="small muted">
                {c.done}/{c.all}
              </span>
              <CopyText text={groupAsText(db, g.id)} label="" className="icon-btn copy-btn" />
              {g.kind === 'trip' ? (
                <Link href={`/trips/${g.id}`} className="btn small">
                  Open trip
                </Link>
              ) : (
                <form action={convertToTrip}>
                  <input type="hidden" name="id" value={g.id} />
                  <input type="hidden" name="open" value="1" />
                  <button className="icon-btn" title="Turn into a trip" aria-label={`Turn ${g.name} into a trip`}>
                    <Icon name="plane-departure" />
                  </button>
                </form>
              )}
              {c.done > 0 && (
                <form action={clearDone}>
                  <input type="hidden" name="projectId" value={g.id} />
                  <button className="btn small ghost" title="Remove finished tasks in this group">
                    Clear done
                  </button>
                </form>
              )}
            </div>
            {c.all > 0 && (
              <div className="progress" aria-hidden="true">
                <span style={{ width: `${Math.round((c.done / c.all) * 100)}%` }} />
              </div>
            )}
            <TaskList groupId={g.id} />
            <AddRow g={g} />

            {subs.map((sub) => {
              const sc = counts([sub.id])
              return (
                <div key={sub.id} className="subgroup">
                  <div className="group-head sub">
                    <Icon name="corner-down-right" className="faint" />
                    <b className="truncate">{sub.name}</b>
                    <span className="small muted">
                      {sc.done}/{sc.all}
                    </span>
                    {sc.done > 0 && (
                      <form action={clearDone}>
                        <input type="hidden" name="projectId" value={sub.id} />
                        <button className="btn small ghost">Clear done</button>
                      </form>
                    )}
                  </div>
                  <TaskList groupId={sub.id} />
                  <AddRow g={sub} />
                </div>
              )
            })}

            <form action={addTaskGroup} className="item inline-add subgroup-add">
              <input type="hidden" name="parentId" value={g.id} />
              <input type="hidden" name="area" value={g.area} />
              <Icon name="folder-plus" className="faint" />
              <input type="text" name="name" placeholder={`New subgroup in ${g.name}`} required aria-label={`New subgroup in ${g.name}`} />
              <SaveButton className="btn small" savedText="Subgroup added">Add</SaveButton>
            </form>
          </section>
        )
      })}

      {ungrouped.length > 0 && (
        <section className="list">
          <div className="group-head">
            <span className="dot-mark" />
            <b>No group</b>
            <span className="small muted">
              {ungrouped.filter((t) => t.status === 'done').length}/{ungrouped.length}
            </span>
          </div>
          <TaskList groupId="" />
          <AddRow g={{ id: '', name: 'No group', area: 'personal' }} />
        </section>
      )}

      <form action={addTaskGroup} className="card pad new-group">
        <Icon name="folder-plus" className="faint" />
        <input type="text" name="name" placeholder="New group, e.g. Moving house" required aria-label="Group name" />
        <select name="area" defaultValue="personal" aria-label="Area">
          <option value="personal">Personal</option>
          <option value="work">Work</option>
        </select>
        <SaveButton className="btn primary small" savedText="Group created">Create</SaveButton>
        <Link href="/trips" className="small muted full-row">
          <Icon name="plane" /> Planning a trip? Create it in Trips
        </Link>
      </form>
    </div>
  )
}

// ---------------- Habits ----------------

function Habits({ db, today }: { db: DB; today: string }) {
  const habits = db.habits.filter((h) => !h.archived)
  const archived = db.habits.filter((h) => h.archived)
  const last30 = Array.from({ length: 30 }, (_, i) => addDays(today, i - 29))
  const groups = groupOptions(db)
  const sections = [
    ...groups.filter((g) => habits.some((h) => h.groupId === g.id)).map((g) => ({ id: g.id, label: g.label })),
    ...(habits.some((h) => !h.groupId || !groups.some((g) => g.id === h.groupId)) ? [{ id: '', label: habits.some((h) => h.groupId) ? 'Other habits' : '' }] : []),
  ]
  const inSection = (id: string) => habits.filter((h) => (id ? h.groupId === id : !h.groupId || !groups.some((g) => g.id === h.groupId)))

  return (
    <>
      <p className="small muted" style={{ margin: '12px 2px 0' }}>
        Missing one day is fine. Just don&apos;t miss twice in a row.
      </p>
      {habits.length === 0 && <div className="card empty" style={{ marginTop: 10 }}>No habits yet. Add one below or type &quot;gym 3x a week&quot; in quick add.</div>}
      {sections.map((sec) => {
        const list = inSection(sec.id)
        const dueToday = list.filter((h) => habitActiveToday(db, h, today))
        const doneToday = dueToday.filter((h) => logStatus(db, h.id, today) === 'done').length
        const allDone = dueToday.length > 0 && doneToday === dueToday.length
        return (
          <section key={sec.id || 'none'} className="habit-group">
            {sec.label && (
              <div className="row habit-group-head">
                {sec.id ? <span className={`dot-mark gshade g${shadeOf(sec.id)}`} /> : <Icon name="stack-2" className="faint" />}
                <b className="grow truncate">{sec.label}</b>
                {dueToday.length > 0 && (
                  <span className="small muted">
                    {doneToday}/{dueToday.length} today
                  </span>
                )}
                {sec.id && dueToday.length > 1 && (
                  <form action={completeHabitGroup}>
                    <input type="hidden" name="groupId" value={sec.id} />
                    <input type="hidden" name="date" value={today} />
                    {allDone && <input type="hidden" name="undo" value="1" />}
                    <SaveButton className="btn small" savedText={allDone ? 'Cleared' : 'All done'}>
                      {allDone ? 'Undo all' : 'Did all'}
                    </SaveButton>
                  </form>
                )}
              </div>
            )}
            <div className="stack">
              {list.map((h) => {
                const { streak, atRisk } = habitStreak(db, h, today)
                const st = logStatus(db, h.id, today)
                const doneNow = st === 'done'
                const goal = habitGoal(h)
                const count = habitCount(db, h, today)
                const due = habitActiveToday(db, h, today)
                const weekly = h.target.kind === 'weekly' ? `${weekDoneCount(db, h, today)} of ${h.target.times} this week` : null
                return (
                  <details key={h.id} className="card">
                    <summary className="disclosure">
                      <HabitButton habit={h} date={today} done={doneNow} atRisk={atRisk} count={count} bare />
                      <div className="grow" style={{ minWidth: 0 }}>
                        <div className="row">
                          <b className="grow truncate">{h.name}</b>
                          {atRisk && <span className="tag warn">don&apos;t miss twice</span>}
                          {!due && !doneNow && <span className="tag neutral">{st === 'skip' ? 'skipped' : 'rest day'}</span>}
                        </div>
                        <div className="small muted">
                          {scheduleLabel(h)}
                          {goal > 1 ? ` · ${count}/${goal}${h.unit ? ` ${h.unit}` : ''} today` : ''}
                          {' · '}
                          {weekly ? `${weekly} · ${streak} wk streak` : `${streak} day streak`}
                          {h.nudgeTime ? ` · ${h.nudgeTime}` : ''}
                        </div>
                        <div className="heat" aria-label="Last 30 days">
                          {last30.map((d) => {
                            const s2 = logStatus(db, h.id, d)
                            const dueD = habitDueOn(h, d) && d >= h.createdAt.slice(0, 10)
                            return <span key={d} title={d} className={s2 === 'done' ? 'done' : s2 === 'skip' ? 'skip' : !dueD ? 'off' : ''} />
                          })}
                        </div>
                      </div>
                    </summary>
                    <div className="disclosure-body stack">
                      <div className="row wrap">
                        {goal > 1 && count > 0 && (
                          <form action={undoHabitStep}>
                            <input type="hidden" name="id" value={h.id} />
                            <input type="hidden" name="date" value={today} />
                            <button className="btn small">
                              <Icon name="minus" /> One less
                            </button>
                          </form>
                        )}
                        <form action={toggleHabit}>
                          <input type="hidden" name="id" value={h.id} />
                          <input type="hidden" name="date" value={addDays(today, -1)} />
                          <button className="btn small">{logStatus(db, h.id, addDays(today, -1)) === 'done' ? 'Undo yesterday' : 'Did it yesterday'}</button>
                        </form>
                        <form action={toggleHabit}>
                          <input type="hidden" name="id" value={h.id} />
                          <input type="hidden" name="date" value={today} />
                          <input type="hidden" name="status" value="skip" />
                          <button className="btn small">{st === 'skip' ? 'Unskip today' : 'Skip today'}</button>
                        </form>
                        <form action={archiveHabit} className="right">
                          <input type="hidden" name="id" value={h.id} />
                          <button className="btn small ghost">Archive</button>
                        </form>
                      </div>
                      <HabitForm h={h} groups={groups} />
                    </div>
                  </details>
                )
              })}
            </div>
          </section>
        )
      })}

      <details className="card" style={{ marginTop: 14 }}>
        <summary className="disclosure">
          <Icon name="plus" /> New habit
          <Icon name="chevron-right" className="chev" />
        </summary>
        <div className="disclosure-body">
          <HabitForm groups={groups} />
        </div>
      </details>

      {archived.length > 0 && (
        <>
          <h2>Archived</h2>
          <div className="list">
            {archived.map((h) => (
              <form key={h.id} action={archiveHabit} className="item">
                <input type="hidden" name="id" value={h.id} />
                <span className="title muted">{h.name}</span>
                <button className="btn small">Restore</button>
              </form>
            ))}
          </div>
        </>
      )}
    </>
  )
}
