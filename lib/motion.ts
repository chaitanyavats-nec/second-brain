// Small motion kit, all Web Animations API so nothing waits on React.

export const reduced = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
/** Resolves when an animation ends, or after its duration anyway, so a paused page never blocks a save. */
export const settled = (a: Animation, ms: number) => Promise.race([a.finished.catch(() => undefined), wait(ms + 80)])
export const EASE_OUT = 'cubic-bezier(0.22, 1, 0.36, 1)'
export const SPRING = 'cubic-bezier(0.34, 1.56, 0.64, 1)'

/** Folds a row's height away so the list closes the gap smoothly. */
export async function collapse(el: HTMLElement, ms = 240) {
  if (reduced()) return
  const h = el.getBoundingClientRect().height
  el.style.overflow = 'hidden'
  await settled(
    el.animate(
      [
        { height: `${h}px`, opacity: 1, marginTop: getComputedStyle(el).marginTop },
        { height: '0px', opacity: 0, marginTop: '0px', paddingTop: '0px', paddingBottom: '0px' },
      ],
      { duration: ms, easing: EASE_OUT, fill: 'forwards' },
    ),
    ms,
  )
}

/**
 * Task check-off: box pops, a coloured line strikes through the title,
 * a wash fills the row, then the row slides out to the right and folds away.
 */
export async function completeTask(row: HTMLElement) {
  if (reduced()) return
  const item = (row.querySelector('.item') as HTMLElement) || row
  item.classList.add('completing')
  await wait(620)
  await settled(
    item.animate(
      [
        // wind up: pull back and squash a little, hold, then spring out to the right
        { transform: 'translateX(0) scaleX(1)', opacity: 1, easing: 'cubic-bezier(0.33, 0, 0.2, 1)' },
        { transform: 'translateX(-9%) scaleX(0.97)', opacity: 1, offset: 0.42, easing: 'linear' },
        { transform: 'translateX(-9%) scaleX(0.97)', opacity: 1, offset: 0.5, easing: 'cubic-bezier(0.5, 1.6, 0.6, 1)' },
        { transform: 'translateX(18%) scaleX(1.02)', opacity: 1, offset: 0.66, easing: 'cubic-bezier(0.55, 0, 0.9, 0.4)' },
        { transform: 'translateX(115%) scaleX(1)', opacity: 0 },
      ],
      { duration: 620, fill: 'forwards' },
    ),
    620,
  )
  await collapse(row, 220)
}

// ---------- habit celebrations: a different one each time ----------

const COLORS = ['var(--h-habit)', 'var(--h-task)', 'var(--h-mood)', 'var(--h-food)', 'var(--h-trip)', 'var(--h-people)']
const pick = <T,>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)]

function layer(target: HTMLElement) {
  const r = target.getBoundingClientRect()
  const box = document.createElement('div')
  box.className = 'fx-layer'
  box.style.left = `${r.left + r.width / 2}px`
  box.style.top = `${r.top + r.height / 2}px`
  document.body.appendChild(box)
  setTimeout(() => box.remove(), 1600)
  return box
}
function dot(box: HTMLElement, cls: string, color: string, html = '') {
  const d = document.createElement('span')
  d.className = cls
  d.style.color = color
  d.style.background = cls === 'fx-dot' ? color : ''
  d.innerHTML = html
  box.appendChild(d)
  return d
}

const effects: ((el: HTMLElement) => void)[] = [
  // confetti burst
  (el) => {
    const box = layer(el)
    for (let i = 0; i < 18; i++) {
      const d = dot(box, 'fx-dot', pick(COLORS))
      const a = (Math.PI * 2 * i) / 18 + Math.random() * 0.3
      const dist = 38 + Math.random() * 34
      d.style.borderRadius = i % 3 ? '2px' : '50%'
      d.animate(
        [
          { transform: 'translate(-50%,-50%) scale(0.4) rotate(0deg)', opacity: 1 },
          { transform: `translate(calc(-50% + ${Math.cos(a) * dist}px), calc(-50% + ${Math.sin(a) * dist + 18}px)) scale(1) rotate(${200 + Math.random() * 300}deg)`, opacity: 0 },
        ],
        { duration: 760 + Math.random() * 300, easing: EASE_OUT, fill: 'forwards' },
      )
    }
  },
  // ripple rings
  (el) => {
    const box = layer(el)
    for (let i = 0; i < 3; i++) {
      const d = dot(box, 'fx-ring', 'var(--h-habit)')
      d.animate([{ transform: 'translate(-50%,-50%) scale(0.6)', opacity: 0.9 }, { transform: 'translate(-50%,-50%) scale(2.6)', opacity: 0 }], {
        duration: 900,
        delay: i * 140,
        easing: EASE_OUT,
        fill: 'both',
      })
    }
  },
  // stars float up
  (el) => {
    const box = layer(el)
    for (let i = 0; i < 7; i++) {
      const d = dot(box, 'fx-icon', pick(COLORS), '<i class="ti ti-star-filled"></i>')
      const x = (Math.random() - 0.5) * 70
      d.animate(
        [
          { transform: 'translate(-50%,-50%) scale(0)', opacity: 0 },
          { transform: `translate(calc(-50% + ${x * 0.4}px), calc(-50% - 20px)) scale(1.1)`, opacity: 1, offset: 0.3 },
          { transform: `translate(calc(-50% + ${x}px), calc(-50% - ${60 + Math.random() * 30}px)) scale(0.7) rotate(${x * 3}deg)`, opacity: 0 },
        ],
        { duration: 1000, delay: i * 50, easing: EASE_OUT, fill: 'both' },
      )
    }
  },
  // jelly bounce with a flash
  (el) => {
    el.animate(
      [
        { transform: 'scale(1)' },
        { transform: 'scale(1.35, 0.75)' },
        { transform: 'scale(0.8, 1.25)' },
        { transform: 'scale(1.12, 0.9)' },
        { transform: 'scale(0.96, 1.04)' },
        { transform: 'scale(1)' },
      ],
      { duration: 700, easing: 'ease-out' },
    )
    const box = layer(el)
    const d = dot(box, 'fx-ring', 'var(--h-mood)')
    d.animate([{ transform: 'translate(-50%,-50%) scale(0.8)', opacity: 0.8, borderWidth: '10px' }, { transform: 'translate(-50%,-50%) scale(2)', opacity: 0, borderWidth: '1px' }], {
      duration: 600,
      easing: EASE_OUT,
      fill: 'forwards',
    })
  },
  // spin and sparkle
  (el) => {
    el.animate([{ transform: 'rotate(0) scale(1)' }, { transform: 'rotate(200deg) scale(1.25)' }, { transform: 'rotate(360deg) scale(1)' }], { duration: 650, easing: SPRING })
    const box = layer(el)
    for (let i = 0; i < 8; i++) {
      const a = (Math.PI * 2 * i) / 8
      const d = dot(box, 'fx-icon', pick(COLORS), '<i class="ti ti-sparkles"></i>')
      d.animate(
        [
          { transform: 'translate(-50%,-50%) scale(0)', opacity: 1 },
          { transform: `translate(calc(-50% + ${Math.cos(a) * 46}px), calc(-50% + ${Math.sin(a) * 46}px)) scale(1)`, opacity: 1, offset: 0.6 },
          { transform: `translate(calc(-50% + ${Math.cos(a) * 56}px), calc(-50% + ${Math.sin(a) * 56}px)) scale(0)`, opacity: 0 },
        ],
        { duration: 800, easing: EASE_OUT, fill: 'forwards' },
      )
    }
  },
  // fireworks: two staggered bursts of streaks
  (el) => {
    const box = layer(el)
    for (let b = 0; b < 2; b++) {
      const ox = (b ? 1 : -1) * 22
      for (let i = 0; i < 10; i++) {
        const d = dot(box, 'fx-streak', pick(COLORS))
        d.style.background = d.style.color
        const a = (360 / 10) * i
        d.animate(
          [
            { transform: `translate(${ox}px, -30px) rotate(${a}deg) translateY(0) scaleY(0.2)`, opacity: 1 },
            { transform: `translate(${ox}px, -30px) rotate(${a}deg) translateY(-34px) scaleY(1)`, opacity: 1, offset: 0.5 },
            { transform: `translate(${ox}px, -30px) rotate(${a}deg) translateY(-48px) scaleY(0.2)`, opacity: 0 },
          ],
          { duration: 750, delay: b * 220, easing: EASE_OUT, fill: 'both' },
        )
      }
    }
  },
  // emoji rain
  (el) => {
    const box = layer(el)
    const set = pick([['🎉', '✨', '💪'], ['🔥', '⭐', '🙌'], ['🌱', '🌼', '💧'], ['🥳', '🎊', '💜']])
    for (let i = 0; i < 9; i++) {
      const d = dot(box, 'fx-emoji', 'inherit', set[i % set.length])
      const x = (Math.random() - 0.5) * 90
      d.animate(
        [
          { transform: `translate(-50%, -50%) translateY(0) scale(0.3)`, opacity: 0 },
          { transform: `translate(calc(-50% + ${x * 0.5}px), -50%) translateY(-50px) scale(1)`, opacity: 1, offset: 0.35 },
          { transform: `translate(calc(-50% + ${x}px), -50%) translateY(30px) scale(0.8) rotate(${x * 2}deg)`, opacity: 0 },
        ],
        { duration: 1100, delay: i * 45, easing: 'cubic-bezier(0.2, 0.8, 0.4, 1)', fill: 'both' },
      )
    }
  },
]

let last = -1
/** Plays a random celebration (never the same one twice in a row). */
export function celebrate(el: HTMLElement) {
  if (reduced()) return
  let i = Math.floor(Math.random() * effects.length)
  if (i === last) i = (i + 1) % effects.length
  last = i
  effects[i](el)
  navigator.vibrate?.(18)
}
