import Link from 'next/link'
import { loadDb, storageMode } from '@/lib/db'
import { addDays, daysBetween, relLabel, startOfWeek, todayISO } from '@/lib/dates'
import { habitDueOn, logStatus, upcomingEvents } from '@/lib/logic'
import { aiEnabled } from '@/lib/ai'
import { pushEnabled, vapidPublicKey } from '@/lib/push'
import { bulletText } from '@/lib/personmd'
import { Icon } from '@/components/ui'
import AskBrain from '@/components/AskBrain'
import { NoteView } from '@/components/Notes'
import PushManager from '@/components/PushManager'
import { addIdea, completeReview, deleteIdea, loadDemoData, rateIdea } from '../actions'

export const dynamic = 'force-dynamic'

interface Hit {
  href: string
  title: string
  sub: string
  icon: string
}

function snippet(text: string, q: string): string {
  const i = text.toLowerCase().indexOf(q)
  if (i < 0) return ''
  const start = Math.max(0, i - 30)
  return (start ? '…' : '') + text.slice(start, i + q.length + 50).replace(/\s+/g, ' ') + '…'
}

export default async function BrainPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q = '' } = await searchParams
  const db = await loadDb()
  const today = todayISO()
  const query = q.trim().toLowerCase()

  const hits: Hit[] = []
  if (query) {
    for (const p of db.people) {
      const lines = p.notesMd.split('\n').filter((l) => /^\s*-/.test(l) && l.toLowerCase().includes(query))
      if (p.name.toLowerCase().includes(query) || lines.length)
        hits.push({ href: `/people/${p.id}`, title: p.name, sub: lines.slice(0, 2).map(bulletText).join(' · ') || 'Person', icon: 'user' })
    }
    for (const t of db.tasks)
      if (t.title.toLowerCase().includes(query)) hits.push({ href: '/plan?view=tasks', title: t.title, sub: t.status === 'done' ? 'Done task' : 'Task', icon: 'checkbox' })
    for (const pr of db.projects) {
      const blob = `${pr.name} ${pr.lastStep} ${pr.nextStep}`
      if (blob.toLowerCase().includes(query)) hits.push({ href: '/plan?view=tasks', title: pr.name, sub: `Next: ${pr.nextStep}`, icon: 'folder' })
    }
    for (const i of db.ideas) if (i.text.toLowerCase().includes(query)) hits.push({ href: '/brain', title: i.text, sub: i.kind === 'idea' ? 'Idea' : 'Note', icon: 'bulb' })
    for (const e of db.events) if (e.title.toLowerCase().includes(query) || e.gift?.idea.toLowerCase().includes(query)) hits.push({ href: e.personId ? `/people/${e.personId}` : '/plan', title: e.title, sub: e.gift ? `Gift: ${e.gift.idea}` : e.date, icon: 'gift' })
    for (const c of db.captures) if (c.text.toLowerCase().includes(query)) hits.push({ href: '/add', title: snippet(c.text, query) || c.text, sub: `Captured ${relLabel(c.createdAt.slice(0, 10), today).toLowerCase()}`, icon: 'inbox' })
  }

  // Weekly review numbers
  const weekStart = startOfWeek(today)
  const lastReview = db.reviews[0]
  const reviewedThisWeek = Boolean(lastReview && lastReview >= weekStart)
  const tasksDone = db.tasks.filter((t) => t.doneAt && t.doneAt.slice(0, 10) >= weekStart).length
  let due = 0
  let hit = 0
  for (const h of db.habits.filter((x) => !x.archived)) {
    for (let d = weekStart; d <= today; d = addDays(d, 1)) {
      if (h.target.kind === 'weekly') continue
      if (!habitDueOn(h, d)) continue
      due++
      if (logStatus(db, h.id, d) === 'done') hit++
    }
    if (h.target.kind === 'weekly') {
      due += h.target.times
      hit += Math.min(h.target.times, db.habitLogs.filter((l) => l.habitId === h.id && l.status === 'done' && l.date >= weekStart && l.date <= today).length)
    }
  }
  const peopleReached = db.people.filter((p) => p.lastTalked && p.lastTalked >= weekStart).length
  const inbox = db.captures.filter((c) => c.status === 'inbox').length
  const stale = db.projects.filter((p) => !p.archived && daysBetween(p.updatedAt.slice(0, 10), today) > 7).length
  const owe = db.people.filter((p) => p.oweUpdate).length
  const next14 = upcomingEvents(db, today, 14).length
  const overdue = db.tasks.filter((t) => t.status !== 'done' && t.due && t.due < today).length

  const steps: { done: boolean; text: string; href: string }[] = [
    { done: inbox === 0, text: inbox ? `Clear the inbox (${inbox})` : 'Inbox is clear', href: '/add' },
    { done: overdue === 0, text: overdue ? `Re-date or drop ${overdue} overdue task${overdue > 1 ? 's' : ''}` : 'No overdue tasks', href: '/plan?view=tasks' },
    { done: false, text: `Check the next 2 weeks (${next14} event${next14 === 1 ? '' : 's'})`, href: '/plan?mode=month' },
    { done: stale === 0, text: stale ? `Update ${stale} stalled project${stale > 1 ? 's' : ''}` : 'Projects are fresh', href: '/plan?view=tasks' },
    { done: owe === 0, text: owe ? `Send ${owe} owed update${owe > 1 ? 's' : ''}` : 'No updates owed', href: '/people' },
    { done: false, text: 'Star your top 3 for next week', href: '/plan?view=tasks' },
  ]

  const ideas = db.ideas.filter((i) => i.worthIt !== 'no')
  const parked = db.ideas.filter((i) => i.worthIt === 'no')

  return (
    <main className="page">
      <h1>Brain</h1>
      <p className="sub">Search everything, park ideas, review your week.</p>

      <form style={{ marginTop: 14 }}>
        <input type="search" name="q" defaultValue={q} placeholder="Search people, tasks, ideas" aria-label="Search" />
      </form>
      {query && (
        <div className="list" style={{ marginTop: 10 }}>
          {hits.length === 0 && <div className="empty">No matches for “{q}”.</div>}
          {hits.slice(0, 30).map((h, i) => (
            <Link key={i} href={h.href} className="item">
              <Icon name={h.icon} className="muted" />
              <div className="title">
                <div className="truncate">{h.title}</div>
                <div className="small muted truncate">{h.sub}</div>
              </div>
            </Link>
          ))}
        </div>
      )}

      <h2>
        <Icon name="sparkles" /> Ask your brain {!aiEnabled && <span className="count small">needs API key</span>}
      </h2>
      <AskBrain />

      <h2>
        Weekly review
        <span className="count">{reviewedThisWeek ? `Done ${relLabel(lastReview!, today).toLowerCase()}` : lastReview ? `Last: ${relLabel(lastReview, today)}` : 'Not done yet'}</span>
      </h2>
      <div className="stat-grid">
        <div className="stat">
          <b>{tasksDone}</b>
          <span>Tasks done</span>
        </div>
        <div className="stat">
          <b>{due ? Math.round((hit / due) * 100) : 0}%</b>
          <span>Habits hit</span>
        </div>
        <div className="stat">
          <b>{peopleReached}</b>
          <span>People reached</span>
        </div>
        <div className="stat">
          <b>{db.ideas.filter((i) => i.createdAt.slice(0, 10) >= weekStart).length}</b>
          <span>Ideas parked</span>
        </div>
      </div>
      <div className="list" style={{ marginTop: 10 }}>
        {steps.map((s, i) => (
          <Link key={i} href={s.href} className="item">
            <Icon name={s.done ? 'circle-check' : 'circle'} className={s.done ? 'check on' : 'check'} />
            <span className={`title ${s.done ? 'muted' : ''}`}>{s.text}</span>
            <Icon name="chevron-right" className="faint" />
          </Link>
        ))}
      </div>
      {!reviewedThisWeek && (
        <form action={completeReview} style={{ marginTop: 10 }}>
          <button className="btn primary block">Finish this week&apos;s review</button>
        </form>
      )}

      <h2>Idea parking lot</h2>
      <form action={addIdea} className="row">
        <input type="text" name="text" placeholder="An app that…" required aria-label="New idea" />
        <button className="btn primary">Park</button>
      </form>
      <div className="list" style={{ marginTop: 10 }}>
        {ideas.length === 0 && <div className="empty">Ideas you park here stop competing with real work.</div>}
        {ideas.map((i) => (
          <div key={i.id} className="item" style={{ alignItems: 'flex-start' }}>
            <Icon name={i.kind === 'note' ? 'note' : 'bulb'} className="muted" />
            <div className="grow">
              <NoteView text={i.text} />
              <div className="row wrap small" style={{ marginTop: 6 }}>
                <span className="muted">Worth it?</span>
                {(['yes', 'maybe', 'no'] as const).map((v) => (
                  <form key={v} action={rateIdea}>
                    <input type="hidden" name="id" value={i.id} />
                    <input type="hidden" name="worthIt" value={v} />
                    <button className={`chip ${i.worthIt === v ? 'on' : ''}`} style={{ height: 26 }}>
                      {v === 'yes' ? 'Yes' : v === 'maybe' ? 'Maybe' : 'No'}
                    </button>
                  </form>
                ))}
              </div>
            </div>
            <form action={deleteIdea}>
              <input type="hidden" name="id" value={i.id} />
              <button className="icon-btn" aria-label="Delete idea">
                <Icon name="trash" />
              </button>
            </form>
          </div>
        ))}
      </div>
      {parked.length > 0 && <p className="small faint">{parked.length} idea{parked.length > 1 ? 's' : ''} marked “no”, hidden.</p>}

      <h2>Settings</h2>
      <div className="card pad stack">
        <div>
          <b className="small">Notifications</b>
          <div style={{ marginTop: 6 }}>
            <PushManager publicKey={pushEnabled ? vapidPublicKey : undefined} />
          </div>
        </div>
        <div className="small muted">
          Storage: {storageMode} · AI sorting: {aiEnabled ? 'on' : 'off (rules)'} · Calendar sync: {db.settings.lastSync ? relLabel(db.settings.lastSync.slice(0, 10), today).toLowerCase() : 'never'}
        </div>
        <div className="row wrap">
          <a className="btn small" href="/api/export">
            <Icon name="download" /> Export all data
          </a>
          {!db.people.length && !db.tasks.length && !db.habits.length && (
            <form action={loadDemoData}>
              <button className="btn small">Load examples</button>
            </form>
          )}
        </div>
      </div>
    </main>
  )
}
