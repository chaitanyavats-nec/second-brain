'use client'

import { useState } from 'react'
import { logFood } from '@/app/actions'
import type { FoodLog } from '@/lib/types'
import type { Option } from './Pickers'
import { SaveButton } from './TaskControls'

const KINDS = ['restaurant', 'cafe', 'street', 'bar', 'bakery', 'home', 'other'] as const

/** Log a dish: where, how good, would you order it again, who you were with. */
export default function FoodForm({ places, people, entry, placeId, back }: { places: Option[]; people: Option[]; entry?: FoodLog; placeId?: string; back?: string }) {
  const [place, setPlace] = useState(entry?.placeId || placeId || '')
  const [rating, setRating] = useState(entry?.rating || 0)
  const [again, setAgain] = useState(entry?.again || '')
  const [withIds, setWith] = useState<string[]>(entry?.withIds || [])
  return (
    <form action={logFood} className="form-grid">
      {entry && <input type="hidden" name="id" value={entry.id} />}
      {back && <input type="hidden" name="back" value={back} />}
      <input type="hidden" name="rating" value={rating || ''} />
      <input type="hidden" name="again" value={again} />
      {withIds.map((id) => (
        <input key={id} type="hidden" name="withIds" value={id} />
      ))}
      <label className="field full">
        What did you have
        <input type="text" name="dish" required defaultValue={entry?.dish || ''} placeholder="Butter garlic prawns" />
      </label>
      <label className="field full">
        Where
        <select name="placeId" value={place} onChange={(e) => setPlace(e.target.value)}>
          <option value="">Not saying</option>
          {places.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
          <option value="__new__">+ New place…</option>
        </select>
      </label>
      {place === '__new__' && (
        <>
          <label className="field full">
            Place name
            <input type="text" name="newPlace" required placeholder="Gajalee" autoFocus />
          </label>
          <label className="field">
            Kind
            <select name="placeKind" defaultValue="restaurant">
              {KINDS.map((k) => (
                <option key={k} value={k}>
                  {k[0].toUpperCase() + k.slice(1)}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            Area
            <input type="text" name="placeArea" placeholder="Bandra" />
          </label>
        </>
      )}
      <div className="field full">
        How was it
        <div className="stars" role="radiogroup" aria-label="Rating">
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={`${n} of 5`} className={n <= rating ? 'on' : ''} onClick={() => setRating(rating === n ? 0 : n)}>
              <i className={`ti ti-star${n <= rating ? '-filled' : ''}`} aria-hidden="true" />
            </button>
          ))}
        </div>
      </div>
      <div className="field full">
        Order it again
        <div className="seg">
          {(
            [
              ['yes', 'Yes'],
              ['maybe', 'Maybe'],
              ['no', 'No'],
            ] as const
          ).map(([k, l]) => (
            <button key={k} type="button" className={again === k ? 'on' : ''} onClick={() => setAgain(again === k ? '' : k)}>
              {l}
            </button>
          ))}
        </div>
      </div>
      <label className="field">
        Date
        <input type="date" name="date" defaultValue={entry?.date || ''} />
      </label>
      <label className="field">
        Price
        <input type="number" name="price" inputMode="decimal" min={0} defaultValue={entry?.price || ''} placeholder="₹" />
      </label>
      {people.length > 0 && (
        <div className="field full">
          With
          <div className="chips">
            {people.slice(0, 24).map((p) => (
              <button key={p.id} type="button" className={`chip ${withIds.includes(p.id) ? 'on' : ''}`} onClick={() => setWith((xs) => (xs.includes(p.id) ? xs.filter((x) => x !== p.id) : [...xs, p.id]))}>
                {p.label}
              </button>
            ))}
          </div>
        </div>
      )}
      <label className="field full">
        Notes
        <textarea name="notes" rows={2} defaultValue={entry?.notes || ''} placeholder="Too salty, ask for less spice next time" />
      </label>
      <SaveButton className="btn primary full" savedText="Logged">
        {entry ? 'Save' : 'Log it'}
      </SaveButton>
    </form>
  )
}
