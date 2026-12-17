'use client'

import BulletText from '@/components/BulletText'
import { useState, useTransition } from 'react'
import { NOTE_CATEGORIES } from '@/lib/personmd'
import { NoteDraft, previewPersonNote, savePersonNotes } from '@/app/actions'

const TONE: Record<string, string> = {
  'Food/Avoid': 'danger',
  Dislikes: 'danger',
  'Topics to avoid': 'danger',
  'Food/Loves': 'success',
  Likes: 'success',
  Interests: 'success',
  Wishlist: 'warn',
  Experiences: 'warn',
}

// Most-used chips first; the rest sit behind "More"
const MAIN = ['Likes', 'Dislikes', 'Food/Loves', 'Wishlist', 'Interests']

export default function PersonNote({ personId, name }: { personId: string; name: string }) {
  const [text, setText] = useState('')
  const [section, setSection] = useState('Auto')
  const [more, setMore] = useState(false)
  const [drafts, setDrafts] = useState<NoteDraft[] | null>(null)
  const [result, setResult] = useState<string[] | null>(null)
  const [error, setError] = useState('')
  const [pending, start] = useTransition()

  const chips = more ? NOTE_CATEGORIES : NOTE_CATEGORIES.filter((c) => MAIN.includes(c.key) || c.key === section)

  const preview = () => {
    if (!text.trim()) {
      setError('Write a note first.')
      return
    }
    setError('')
    setResult(null)
    start(async () => setDrafts(await previewPersonNote(personId, text, section)))
  }

  const save = () => {
    if (!drafts?.length) return
    start(async () => {
      setResult(await savePersonNotes(personId, drafts))
      setDrafts(null)
      setText('')
    })
  }

  return (
    <div className="card pad stack">
      <div className="row">
        <i className="ti ti-notes" aria-hidden="true" />
        <b className="grow">Quick note about {name.split(' ')[0]}</b>
      </div>
      <BulletText
        value={text}
        rows={3}
        placeholder="One thing per line. Enter starts the next."
        onValue={(v) => {
          setText(v)
          setDrafts(null)
          setError('')
        }}
      />
      {error && <div className="error">{error}</div>}
      <div>
        <p className="small muted" style={{ margin: '0 0 6px' }}>
          Save under
        </p>
        <div className="chips">
          <button type="button" className={`chip ${section === 'Auto' ? 'on' : ''}`} onClick={() => setSection('Auto')}>
            Auto
          </button>
          {chips.map((c) => (
            <button type="button" key={c.key} className={`chip ${section === c.key ? 'on' : ''}`} onClick={() => setSection(c.key)}>
              {c.label}
            </button>
          ))}
          <button type="button" className="chip" onClick={() => setMore(!more)}>
            {more ? 'Less' : 'More'}
          </button>
        </div>
      </div>

      {drafts && (
        <>
          <p className="small muted" style={{ margin: '4px 0 0' }}>
            Will add
          </p>
          <div className="list">
            {drafts.length === 0 && <div className="empty">Nothing to save.</div>}
            {drafts.map((d, i) => (
              <div key={i} className="item">
                <select
                  value={d.section}
                  aria-label="Section"
                  style={{ width: 'auto', maxWidth: '45%', fontSize: 13, padding: '5px 8px' }}
                  onChange={(e) => setDrafts(drafts.map((x, j) => (j === i ? { ...x, section: e.target.value } : x)))}
                  className={`tag ${TONE[d.section] || 'neutral'}`}
                >
                  {NOTE_CATEGORIES.map((c) => (
                    <option key={c.key} value={c.key}>
                      {c.label}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={d.text}
                  aria-label="Note"
                  onChange={(e) => setDrafts(drafts.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))}
                />
                <button className="icon-btn" aria-label="Remove" onClick={() => setDrafts(drafts.filter((_, j) => j !== i))}>
                  <i className="ti ti-x" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        </>
      )}

      {result && (
        <div className="toast">
          {result.map((r, i) => (
            <div key={i}>{r}</div>
          ))}
        </div>
      )}

      {drafts ? (
        <button className="btn primary block" onClick={save} disabled={pending || !drafts.length}>
          {pending ? 'Saving…' : `Save ${drafts.length} note${drafts.length === 1 ? '' : 's'}`}
        </button>
      ) : (
        <button className="btn block" onClick={preview} disabled={pending}>
          {pending ? 'Sorting…' : 'Preview'}
        </button>
      )}
    </div>
  )
}
