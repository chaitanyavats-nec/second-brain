'use client'

import { useState } from 'react'
import { logMood } from '@/app/actions'
import { SaveButton } from './TaskControls'
import { BASE_TRIGGERS, MOODS } from '@/lib/mood'


const FEELINGS: Record<'low' | 'mid' | 'high', string[]> = {
  low: ['anxious', 'tired', 'stressed', 'sad', 'irritated', 'lonely', 'overwhelmed', 'bored'],
  mid: ['calm', 'tired', 'meh', 'distracted', 'content', 'restless'],
  high: ['happy', 'calm', 'grateful', 'proud', 'energetic', 'loved', 'focused', 'relaxed'],
}


/**
 * Quick check-in: pick a face and you can save right away. Feelings, triggers
 * and a note are optional and only show once a face is picked.
 */
export default function MoodCheckin({ triggers = [], compact = false, back }: { triggers?: string[]; compact?: boolean; back?: string }) {
  const [mood, setMood] = useState<number | null>(null)
  const [feel, setFeel] = useState<string[]>([])
  const [trig, setTrig] = useState<string[]>([])
  const [energy, setEnergy] = useState<number | null>(null)
  const allTriggers = [...new Set([...BASE_TRIGGERS, ...triggers])]
  const band = mood === null ? 'mid' : mood <= 2 ? 'low' : mood === 3 ? 'mid' : 'high'
  const toggle = (xs: string[], set: (v: string[]) => void, x: string) => set(xs.includes(x) ? xs.filter((y) => y !== x) : [...xs, x])

  return (
    <form
      action={async (f) => {
        await logMood(f)
        setMood(null)
        setFeel([])
        setTrig([])
        setEnergy(null)
      }}
      className={`mood-checkin ${compact ? 'compact' : ''}`}
    >
      {back && <input type="hidden" name="back" value={back} />}
      {mood !== null && <input type="hidden" name="mood" value={mood} />}
      {energy !== null && <input type="hidden" name="energy" value={energy} />}
      {feel.map((x) => (
        <input key={x} type="hidden" name="feelings" value={x} />
      ))}
      {trig.map((x) => (
        <input key={x} type="hidden" name="triggers" value={x} />
      ))}
      <div className="mood-faces" role="radiogroup" aria-label="How are you feeling">
        {MOODS.map((m) => (
          <button key={m.v} type="button" role="radio" aria-checked={mood === m.v} className={`m${m.v} ${mood === m.v ? 'on' : ''}`} onClick={() => setMood(mood === m.v ? null : m.v)}>
            <i className={`ti ti-${m.icon}`} aria-hidden="true" />
            <span>{m.label}</span>
          </button>
        ))}
      </div>
      {mood !== null && (
        <div className="stack mood-more">
          <div>
            <div className="small muted">Energy</div>
            <div className="seg">
              {['Low', 'Okay', 'High'].map((l, i) => (
                <button key={l} type="button" className={energy === i + 1 ? 'on' : ''} onClick={() => setEnergy(energy === i + 1 ? null : i + 1)}>
                  {l}
                </button>
              ))}
            </div>
          </div>
          <div>
            <div className="small muted">Feeling</div>
            <div className="chips">
              {[...new Set([...FEELINGS[band], ...feel])].map((x) => (
                <button key={x} type="button" className={`chip ${feel.includes(x) ? 'on' : ''}`} onClick={() => toggle(feel, setFeel, x)}>
                  {x}
                </button>
              ))}
            </div>
          </div>
          <div>
            <div className="small muted">Because of</div>
            <div className="chips">
              {allTriggers.map((x) => (
                <button key={x} type="button" className={`chip ${trig.includes(x) ? 'on' : ''}`} onClick={() => toggle(trig, setTrig, x)}>
                  {x}
                </button>
              ))}
            </div>
            <input type="text" name="newTrigger" placeholder="Something else, like commute" aria-label="Other trigger" style={{ marginTop: 8 }} />
          </div>
          <textarea name="text" rows={2} placeholder="What happened? Optional" aria-label="Note" />
          <SaveButton className="btn primary full" savedText="Mood saved">
            Save check-in
          </SaveButton>
        </div>
      )}
    </form>
  )
}
