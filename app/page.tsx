import Link from 'next/link'
import { loadDb } from '@/lib/db'
import { daysBetween, nowHourMinute, prettyDate, relLabel, todayISO } from '@/lib/dates'
import { agendaFor, giftsToOrder, habitActiveToday, habitCount, habitStreak, logStatus, topThree, upcomingEvents } from '@/lib/logic'
import { HabitButton, Icon, SectionTitle, TaskRow, initials } from '@/components/ui'
import MoodCheckin from '@/components/MoodCheckin'
import { MOODS } from '@/lib/mood'
import { loadDemoData, talkedToday } from './actions'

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
  const waiting = db.tasks.filter((t) => t.status === 'waiting')
  const nextCal = agendaFor(db, today, today).filter((a) => a.type === 'cal')
  const soon = upcomingEvents(db, today, 14).filter((u) => !gifts.some((g) => g.event.id === u.event.id))
  const isEmpty = !db.people.length && !db.tasks.length && !db.habits.length
  const hidden = new Set(db.profile.homeSections || [])
  const show = (k: string) => !hidden.has(k)
  const moodToday = db.moods.filter((m) => m.date === today).sort((a, b) => b.time.localeCompare(a.time))[0]

  return (
    <main className="page">
      <p className="sub">{prettyDate(today)}</p>
      <h1 className="greet">
        {greeting()}
        {db.profile.name ? `, ${db.profile.name.split(' ')[0]}` : ''}
      </h1>

      {!isEmpty && (() => {
        const open = db.tasks.filter((t) => t.status !== 'done')
        const dueToday = open.filter((t) => (t.planned && t.planned <= today) || (t.due && t.due <= today))
        const doneToday = db.tasks.filter((t) => t.doneAt?.slice(0, 10) === today).length
        const taskTotal = dueToday.length + doneToday
        const habitsDone = habits.filter((h) => logStatus(db, h.id, today) === 'done').length
        const timed = [
          ...nextCal.map((c) => (c.type === 'cal' ? { time: c.time || '', title: c.title } : null)),
          ...open.filter((t) => t.planned === today && t.time).map((t) => ({ time: t.time!, title: t.title })),
        ]
          .filter((x): x is { time: string; title: string } => Boolean(x && x.time && x.time >= nowHourMinute()))
          .sort((a, b) => a.time.localeCompare(b.time))
        const next = timed[0]
        const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0)
        const starred = open.filter((t) => t.pinned).length
        return (
          <>
            <div className="hero">
              <div className="hero-stat">
                <span className="hero-k">Tasks</span>
                <b>
                  {doneToday}
                  <span>/{taskTotal}</span>
                </b>
                <span className="hero-bar">
                  <i style={{ width: `${pct(doneToday, taskTotal)}%` }} />
                </span>
              </div>
              <div className="hero-stat">
                <span className="hero-k">Habits</span>
                <b>
                  {habitsDone}
                  <span>/{habits.length}</span>
                </b>
                <span className="hero-bar">
                  <i style={{ width: `${pct(habitsDone, habits.length)}%` }} />
                </span>
              </div>
              <Link href="/plan" className="hero-next">
                <span className="hero-k">Next</span>
                {next ? (
                  <>
                    <b>{next.time}</b>
                    <span className="truncate">{next.title}</span>
                  </>
                ) : (
                  <>
                    <b>Free</b>
                    <span className="truncate">Nothing timed</span>
                  </>
                )}
              </Link>
            </div>

            <nav className="shortcuts" aria-label="Shortcuts">
              {(
                [
                  ['/plan?view=tasks', 'list-check', 'Tasks', open.length, 'task'],
                  ['/plan?view=habits', 'repeat', 'Habits', null, 'habit'],
                  ['/people', 'users', 'Friends', null, 'people'],
                  ['/trips', 'plane', 'Trips', null, 'trip'],
                  ['/food', 'tools-kitchen-2', 'Food', null, 'food'],
                  ['/mood', 'mood-smile', 'Mood', null, 'mood'],
                ] as const
              ).map(([href, icon, label, n, hue]) => (
                <Link key={href} href={href} className={`shortcut hue-${hue}`}>
                  <i className={`ti ti-${icon}`} aria-hidden="true" />
                  <span>{label}</span>
                  {n ? <em>{n}</em> : null}
                </Link>
              ))}
            </nav>
          </>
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

      {show('trip') && (() => {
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

      {show('top') && (
        <>
          <SectionTitle hue="task" href="/plan?view=tasks" count={moreToday ? `+${moreToday} more` : undefined}>
            Today&apos;s top 3
          </SectionTitle>
          <div className="list">
            {top.length ? top.map((t) => <TaskRow key={t.id} task={t} today={today} />) : <div className="empty">Nothing due. Star a task to pin it here.</div>}
          </div>
        </>
      )}

      {show('mood') && !isEmpty && (
        <>
          <SectionTitle hue="mood" href="/mood">Mood</SectionTitle>
          <div className="card pad">
            {moodToday ? (
              <Link href="/mood" className="row">
                <span className={`mood-dot m${moodToday.mood}`}>
                  <Icon name={MOODS[moodToday.mood - 1].icon} />
                </span>
                <span className="grow">
                  {MOODS[moodToday.mood - 1].label} at {moodToday.time}
                  {moodToday.triggers.length ? <span className="muted"> · {moodToday.triggers.slice(0, 2).join(', ')}</span> : null}
                </span>
                <span className="small muted">Check in again</span>
              </Link>
            ) : (
              <>
                <span className="small muted">How are you today?</span>
                <MoodCheckin compact triggers={db.profile.moodTriggers} />
              </>
            )}
          </div>
        </>
      )}

      {show('agenda') && nextCal.length > 0 && (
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

      {show('habits') && habits.length > 0 && (
        <>
          <SectionTitle hue="habit" href="/plan?view=habits" count={`${habits.filter((h) => logStatus(db, h.id, today) === 'done').length} of ${habits.length}`}>
            Habits today
          </SectionTitle>
          <div className="card pad">
            <div className="habits">
              {habits.map((h) => (
                <HabitButton key={h.id} habit={h} done={logStatus(db, h.id, today) === 'done'} count={habitCount(db, h, today)} atRisk={habitStreak(db, h, today).atRisk} />
              ))}
            </div>
          </div>
        </>
      )}

      {show('friends') && show('gifts') && db.people.length > 0 && (() => {
        const rows = db.people
          .map((p) => ({ p, days: p.lastTalked ? daysBetween(p.lastTalked, today) : null }))
          .map((x) => ({ ...x, overdue: x.p.contactGoalDays ? (x.days ?? 999) - x.p.contactGoalDays : -999 }))
          .sort((a, b) => Number(Boolean(b.p.oweUpdate)) - Number(Boolean(a.p.oweUpdate)) || b.overdue - a.overdue || (b.days ?? 9999) - (a.days ?? 9999))
          .slice(0, 12)
        const friendTasks = db.tasks
          .filter((t) => t.status !== 'done' && t.personId)
          .sort((a, b) => (a.due || a.planned || '9999').localeCompare(b.due || b.planned || '9999'))
          .slice(0, 6)
        const name = (id?: string) => db.people.find((x) => x.id === id)?.name.split(' ')[0]
        return (
          <>
            <SectionTitle hue="people" href="/people">
              Friends
            </SectionTitle>
            <div className="friends" data-no-swipe>
              {rows.map(({ p, days, overdue }) => (
                <div key={p.id} className={`friend ${overdue >= 0 ? 'due' : ''}`}>
                  <Link href={`/people/${p.id}`} className="friend-top">
                    <span className="avatar">{initials(p.name)}</span>
                    <b className="truncate">{p.name.split(' ')[0]}</b>
                    <span className="small muted">{days === null ? 'never called' : days === 0 ? 'today' : `${days}d ago`}</span>
                    {p.oweUpdate && <span className="friend-flag">owe update</span>}
                  </Link>
                  <div className="friend-actions">
                    {p.phone ? (
                      <a href={`tel:${p.phone.replace(/[^+\d]/g, '')}`} className="friend-call" aria-label={`Call ${p.name}`}>
                        <Icon name="phone" />
                      </a>
                    ) : (
                      <Link href={`/people/${p.id}`} className="friend-call off" aria-label={`Add a number for ${p.name}`}>
                        <Icon name="phone-plus" />
                      </Link>
                    )}
                    <form action={talkedToday}>
                      <input type="hidden" name="id" value={p.id} />
                      <button className="friend-call" aria-label={`Talked to ${p.name} today`}>
                        <Icon name="check" />
                      </button>
                    </form>
                  </div>
                </div>
              ))}
            </div>
            {(friendTasks.length > 0 || gifts.length > 0) && (
              <div className="list" style={{ marginTop: 10 }}>
                {gifts.map((u) => (
                  <Link key={u.event.id} href={u.person ? `/people/${u.person.id}` : '/plan'} className="item">
                    <Icon name="gift" className="hue-people" />
                    <div className="title">
                      <div className="truncate">{u.event.gift ? u.event.gift.idea : 'Pick a gift'}</div>
                      <div className="small muted truncate">
                        {u.event.title} · {relLabel(u.on, today)}
                      </div>
                    </div>
                    <span className={`tag ${u.daysToOrder < 0 ? 'danger' : 'warn'}`}>{u.daysToOrder < 0 ? 'Late' : `Order ${relLabel(u.orderBy, today).toLowerCase()}`}</span>
                  </Link>
                ))}
                {friendTasks.map((t) => (
                  <TaskRow key={t.id} task={t} today={today} who={name(t.personId)} />
                ))}
              </div>
            )}
          </>
        )
      })()}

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

      {show('waiting') && waiting.length > 0 && (
        <>
          <SectionTitle hue="task" href="/plan?view=tasks&f=waiting" count={waiting.length}>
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
