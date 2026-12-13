import CopyText from '@/components/CopyText'
import Link from 'next/link'
import { loadDb } from '@/lib/db'
import { daysBetween, nextOccurrence, relLabel, todayISO } from '@/lib/dates'
import { Icon, initials } from '@/components/ui'
import { addPerson } from '../actions'

export const dynamic = 'force-dynamic'

export default async function PeoplePage({ searchParams }: { searchParams: Promise<{ q?: string; sort?: string; list?: string }> }) {
  const { q = '', sort = 'attention', list = '' } = await searchParams
  const db = await loadDb()
  const today = todayISO()
  const query = q.trim().toLowerCase()

  const allLists = [...new Set(db.people.flatMap((p) => p.lists || []))].sort((a, b) => a.localeCompare(b))
  const qs = (o: Record<string, string>) => {
    const u = new URLSearchParams({ ...(q && { q }), sort, ...(list && { list }), ...o })
    for (const [k, v] of [...u.entries()]) if (!v) u.delete(k)
    return `/people?${u.toString()}`
  }
  const rows = db.people
    .filter((p) => !list || (p.lists || []).includes(list))
    .filter((p) => !query || p.name.toLowerCase().includes(query) || p.aliases.some((a) => a.toLowerCase().includes(query)) || p.notesMd.toLowerCase().includes(query))
    .map((p) => {
      const since = p.lastTalked ? daysBetween(p.lastTalked, today) : null
      const overdueContact = p.contactGoalDays ? (since ?? 999) - p.contactGoalDays : -999
      const bday = p.birthday ? nextOccurrence(p.birthday.replace(/^--/, '2000-'), true, today) : null
      const attention = (p.oweUpdate ? 1000 : 0) + Math.max(0, overdueContact) * 10 + (bday ? Math.max(0, 30 - daysBetween(today, bday)) : 0)
      return { p, since, overdueContact, bday, attention }
    })
    .sort((a, b) => (sort === 'name' ? a.p.name.localeCompare(b.p.name) : b.attention - a.attention || a.p.name.localeCompare(b.p.name)))

  return (
    <main className="page">
      <div className="header">
        <div className="grow">
          <h1>People</h1>
          <p className="sub">{db.people.length} people</p>
        </div>
        {list && rows.length > 0 && (
          <CopyText
            className="btn small"
            label={`Copy ${list}`}
            text={[list, '', ...rows.map(({ p }) => `- ${p.name}${p.phone ? ` · ${p.phone}` : ''}`)].join('\n')}
          />
        )}
      </div>

      <form className="row" style={{ marginTop: 10 }}>
        <input type="search" name="q" defaultValue={q} placeholder="Search names and notes" aria-label="Search people" />
        <input type="hidden" name="sort" value={sort} />
      </form>
      <div className="chips scroll" style={{ marginTop: 10 }}>
        <Link href={qs({ sort: 'attention' })} className={`chip ${sort !== 'name' ? 'on' : ''}`}>
          Needs attention
        </Link>
        <Link href={qs({ sort: 'name' })} className={`chip ${sort === 'name' ? 'on' : ''}`}>
          A to Z
        </Link>
      </div>
      {allLists.length > 0 && (
        <div className="chips scroll" style={{ marginTop: 8 }} aria-label="Lists">
          <Link href={qs({ list: '' })} className={`chip ${!list ? 'on' : ''}`}>
            <Icon name="users" /> Everyone
          </Link>
          {allLists.map((l) => (
            <Link key={l} href={qs({ list: l })} className={`chip ${list === l ? 'on' : ''}`}>
              {l} <span className="faint">{db.people.filter((p) => (p.lists || []).includes(l)).length}</span>
            </Link>
          ))}
        </div>
      )}

      {rows.length === 0 && <div className="card empty" style={{ marginTop: 12 }}>{query ? 'No one matches that.' : list ? `No one in ${list} yet.` : 'Add your first person below.'}</div>}
      <div className="tiles" style={{ marginTop: 12 }}>
        {rows.map(({ p, since, overdueContact, bday }) => {
          const bdaySoon = bday && daysBetween(today, bday) <= 30
          return (
            <Link key={p.id} href={`/people/${p.id}`} className="tile">
              {p.oweUpdate ? <span className="tag warn tile-flag">Owe update</span> : overdueContact >= 0 ? <span className="tag danger tile-flag">Reach out</span> : bdaySoon ? <span className="tag neutral tile-flag"><Icon name="cake" /> {relLabel(bday!, today)}</span> : null}
              <span className="avatar xl">{initials(p.name)}</span>
              <b className="tile-name truncate">{p.name}</b>
              <span className="small muted truncate">{since === null ? 'Not logged yet' : since === 0 ? 'Talked today' : `Talked ${since}d ago`}</span>
              {(p.lists || []).length > 0 && <span className="small faint truncate">{(p.lists || []).join(' · ')}</span>}
            </Link>
          )
        })}
        <a href="#add-person" className="tile tile-add">
          <span className="avatar xl"><Icon name="plus" /></span>
          <b className="tile-name">Add someone</b>
        </a>
      </div>

      <h2 id="add-person">Add someone</h2>
      <form action={addPerson} className="row">
        {list && <input type="hidden" name="list" value={list} />}
        <input type="text" name="name" placeholder={list ? `Name, added to ${list}` : 'Name'} required aria-label="Name" />
        <button className="btn primary">Add</button>
      </form>
    </main>
  )
}
