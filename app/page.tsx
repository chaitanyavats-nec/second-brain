import Link from 'next/link'
import { loadDb } from '@/lib/db'
import { daysBetween, nowHourMinute, prettyDate, relLabel, todayISO } from '@/lib/dates'
import { agendaFor, giftsToOrder, habitActiveToday, habitStreak, logStatus, reachOut, topThree, upcomingEvents } from '@/lib/logic'
import { HabitButton, Icon, SectionTitle, TaskRow } from '@/components/ui'
import { loadDemoData } from './actions'

export const dynamic = 'force-dynamic'

function greeting() {
  const h = Number(nowHourMinute().slice(0, 2))
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
}

export default async function Home() {
  const db = await loadDb()
  const today = todayISO()
  const inbox = db.captures.filter((c) => c.status === 'inbox').length
  const { top, moreToday } = topThree(db, today)
  const habits = db.habits.filter((h) => habitActiveToday(db, h, today))
  const gifts = giftsToOrder(db, today)
  const owe = db.people.filter((p) => p.oweUpdate)
  const reach = reachOut(db, today)
  const waiting = db.tasks.filter((t) => t.status === 'waiting')
  const nextCal = agendaFor(db, today, today).filter((a) => a.type === 'cal')
  const soon = upcomingEvents(db, today, 14).filter((u) => !gifts.some((g) => g.event.id === u.event.id))
  const isEmpty = !db.people.length && !db.tasks.length && !db.habits.length

  return (
    <main className="page">
      <p className="sub">{prettyDate(today)}</p>
      <h1>{greeting()}</h1>

      {!isEmpty && (() => {
        const open = db.tasks.filter((t) => t.status !== 'done')
        const starred = open.filter((t) => t.pinned).length
        const doneToday = db.tasks.filter((t) => t.doneAt?.slice(0, 10) === today).length
        return (
          <nav className="chips scroll" style={{ marginTop: 12 }} aria-label="Task lists">
            <Link href="/plan?view=tasks" className="chip">
              <Icon name="list-check" /> All tasks <span className="faint">{open.length}</span>
            </Link>
            <Link href="/plan?view=tasks&f=starred" className="chip">
              <Icon name="star" /> Starred <span className="faint">{starred}</span>
            </Link>
            <Link href="/plan?view=tasks&f=groups" className="chip">
              <Icon name="folders" /> Groups
            </Link>
            <Link href="/trips" className="chip">
              <Icon name="plane" /> Trips
            </Link>
            <Link href="/plan?view=tasks&f=done" className="chip">
              <Icon name="circle-check" /> Done <span className="faint">{doneToday} today</span>
            </Link>
          </nav>
        )
      })()}

      {inbox > 0 && (
        <Link href="/add" className="banner">
          <Icon name="inbox" />
          <span className="grow">
            {inbox} capture{inbox > 1 ? 's' : ''} to sort
          </span>
          <Icon name="chevron-right" />
        </Link>
      )}

      {isEmpty && (
        <div className="card pad" style={{ marginTop: 16 }}>
          <h3>Start your second brain</h3>
          <p className="sub" style={{ margin: '6px 0 12px' }}>
            Tap the + button and type anything: a task, a friend's birthday, something they like. Or load a few examples to look around first.
          </p>
          <div className="row">
            <Link href="/add" className="btn primary">
              Quick add
            </Link>
            <form action={loadDemoData}>
              <button className="btn">Load examples</button>
            </form>
          </div>
        </div>
      )}

      {(() => {
        const next = db.projects
          .filter((p) => p.kind === 'trip' && !p.archived && p.startDate && (p.endDate || p.startDate) >= today && daysBetween(today, p.startDate) <= 45)
          .sort((a, b) => a.startDate!.localeCompare(b.startDate!))[0]
        if (!next) return null
        const prep = next.checklist || []
        const left = prep.filter((c) => !c.done).length
        const n = daysBetween(today, next.startDate!)
        return (
          <Link href={`/trips/${next.id}`} className="card pad row" style={{ marginTop: 14 }}>
            <span className="trip-icon sm">
              <Icon name="plane" />
            </span>
            <div className="grow" style={{ minWidth: 0 }}>
              <b className="truncate" style={{ display: 'block', fontWeight: 500 }}>
                {next.name}
              </b>
              <span className="small muted">
                {n > 0 ? `In ${n} day${n > 1 ? 's' : ''}` : 'Happening now'}
                {prep.length ? ` · ${left ? `${left} thing${left > 1 ? 's' : ''} to sort` : 'All prepared'}` : ''}
              </span>
            </div>
            <Icon name="chevron-right" className="faint" />
          </Link>
        )
      })()}

      <SectionTitle href="/plan?view=tasks" count={moreToday ? `+${moreToday} more` : undefined}>
        Today&apos;s top 3
      </SectionTitle>
      <div className="list">
        {top.length ? top.map((t) => <TaskRow key={t.id} task={t} today={today} />) : <div className="empty">Nothing due. Star a task to pin it here.</div>}
      </div>

      {nextCal.length > 0 && (
        <>
          <SectionTitle href="/plan">Calendar</SectionTitle>
          <div className="list">
            {nextCal.slice(0, 3).map((c) =>
              c.type === 'cal' ? (
                <div key={c.id} className="item bar cal">
                  <span className="small muted" style={{ width: 42 }}>
                    {c.time || 'All day'}
                  </span>
                  <span className="title truncate">{c.title}</span>
                </div>
              ) : null,
            )}
          </div>
        </>
      )}

      {habits.length > 0 && (
        <>
          <SectionTitle href="/plan?view=habits" count={`${habits.filter((h) => logStatus(db, h.id, today) === 'done').length} of ${habits.length}`}>
            Habits today
          </SectionTitle>
          <div className="card pad">
            <div className="habits">
              {habits.map((h) => (
                <HabitButton key={h.id} habit={h} done={logStatus(db, h.id, today) === 'done'} atRisk={habitStreak(db, h, today).atRisk} />
              ))}
            </div>
          </div>
        </>
      )}

      {gifts.length > 0 && (
        <>
          <SectionTitle>Order by</SectionTitle>
          <div className="list">
            {gifts.map((u) => (
              <Link key={u.event.id} href={u.person ? `/people/${u.person.id}` : '/plan'} className="item bar people">
                <Icon name="gift" />
                <div className="title">
                  <div className="truncate">{u.event.gift ? u.event.gift.idea : 'Pick a gift'}</div>
                  <div className="small muted">
                    {u.event.title} · {relLabel(u.on, today)}
                  </div>
                </div>
                <span className={`tag ${u.daysToOrder < 0 ? 'danger' : 'warn'}`}>{u.daysToOrder < 0 ? 'Late' : relLabel(u.orderBy, today)}</span>
              </Link>
            ))}
          </div>
        </>
      )}

      {soon.length > 0 && (
        <>
          <SectionTitle>Coming up</SectionTitle>
          <div className="list">
            {soon.slice(0, 4).map((u) => (
              <Link key={u.event.id} href={u.person ? `/people/${u.person.id}` : '/plan'} className="item">
                <Icon name="cake" />
                <span className="title truncate">{u.event.title}</span>
                <span className="tag neutral">{relLabel(u.on, today)}</span>
              </Link>
            ))}
          </div>
        </>
      )}

      {(owe.length > 0 || reach.length > 0) && (
        <>
          <SectionTitle href="/people">You owe an update</SectionTitle>
          <div className="chips">
            {owe.map((p) => (
              <Link key={p.id} href={`/people/${p.id}`} className="chip" title={p.oweUpdate!.text}>
                {p.name}
                {daysBetween(p.oweUpdate!.since, today) > 0 ? ` · ${daysBetween(p.oweUpdate!.since, today)}d` : ''}
              </Link>
            ))}
            {reach
              .filter((r) => !owe.includes(r.person))
              .map((r) => (
                <Link key={r.person.id} href={`/people/${r.person.id}`} className="chip">
                  <Icon name="phone" /> {r.person.name} · {r.days >= 999 ? 'never' : `${r.days}d`}
                </Link>
              ))}
          </div>
        </>
      )}

      {waiting.length > 0 && (
        <>
          <SectionTitle href="/plan?view=tasks&f=waiting" count={waiting.length}>
            Waiting on
          </SectionTitle>
          <div className="list">
            {waiting.slice(0, 3).map((t) => (
              <TaskRow key={t.id} task={t} today={today} />
            ))}
          </div>
        </>
      )}
    </main>
  )
}
