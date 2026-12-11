// Second Brain widget for Scriptable (iPhone).
// 1. Install Scriptable from the App Store.
// 2. New script → paste this whole file → name it "Second Brain".
// 3. Fill in BASE_URL and TOKEN below (TOKEN = API_TOKEN from your .env).
// 4. Home Screen → add a Scriptable widget (small or medium) → long-press → Edit Widget → Script: Second Brain.
//    Lock Screen: add a Scriptable rectangular widget and pick the same script.

const BASE_URL = 'https://your-app.vercel.app' // no trailing slash
const TOKEN = 'paste-your-API_TOKEN-here'

const C = {
  bg: Color.dynamic(new Color('#f6f5f2'), new Color('#121211')),
  text: Color.dynamic(new Color('#1c1b19'), new Color('#efeee9')),
  muted: Color.dynamic(new Color('#6b6a65'), new Color('#a3a19a')),
  warn: Color.dynamic(new Color('#9a5f0c'), new Color('#f0b358')),
  ok: Color.dynamic(new Color('#1d8a66'), new Color('#5dcaa5')),
  danger: Color.dynamic(new Color('#b4371f'), new Color('#f09595')),
}

async function load() {
  const req = new Request(`${BASE_URL}/api/today`)
  req.headers = { Authorization: `Bearer ${TOKEN}` }
  req.timeoutInterval = 15
  return req.loadJSON()
}

function line(stack, text, { size = 13, color = C.text, bold = false, lines = 1 } = {}) {
  const t = stack.addText(text)
  t.font = bold ? Font.semiboldSystemFont(size) : Font.systemFont(size)
  t.textColor = color
  t.lineLimit = lines
  return t
}

function accessory(w, d) {
  // Lock Screen: next thing that matters
  const first = d.top3[0]
  const gift = d.orderBy[0]
  line(w, `${d.habits.done}/${d.habits.total} habits`, { size: 12, bold: true })
  if (first) line(w, `• ${first.title}`, { size: 12 })
  if (gift) line(w, `🎁 ${gift.gift || gift.title}`, { size: 12 })
  else if (d.top3[1]) line(w, `• ${d.top3[1].title}`, { size: 12 })
}

function small(w, d) {
  line(w, 'Today', { size: 12, color: C.muted, bold: true })
  w.addSpacer(4)
  if (!d.top3.length) line(w, 'Nothing due', { color: C.muted })
  for (const t of d.top3.slice(0, 3)) line(w, `• ${t.title}`, { size: 13, lines: 1 })
  w.addSpacer()
  const h = w.addStack()
  line(h, `${d.habits.done}/${d.habits.total} habits`, { size: 11, color: d.habits.done >= d.habits.total ? C.ok : C.warn, bold: true })
  if (d.inbox) {
    h.addSpacer()
    line(h, `${d.inbox} to sort`, { size: 11, color: C.muted })
  }
}

function medium(w, d) {
  const row = w.addStack()
  const left = row.addStack()
  left.layoutVertically()
  row.addSpacer(12)
  const right = row.addStack()
  right.layoutVertically()

  line(left, 'Top 3', { size: 12, color: C.muted, bold: true })
  left.addSpacer(4)
  if (!d.top3.length) line(left, 'Nothing due', { color: C.muted })
  for (const t of d.top3) line(left, `• ${t.title}`, { size: 13 })
  if (d.moreToday) line(left, `+${d.moreToday} more`, { size: 11, color: C.muted })
  left.addSpacer()

  line(right, 'Habits', { size: 12, color: C.muted, bold: true })
  right.addSpacer(2)
  line(right, `${d.habits.done}/${d.habits.total} done`, { size: 13, bold: true, color: d.habits.done >= d.habits.total ? C.ok : C.warn })
  right.addSpacer(6)
  if (d.orderBy.length) {
    const g = d.orderBy[0]
    line(right, 'Order', { size: 12, color: C.muted, bold: true })
    line(right, g.gift || g.title, { size: 12, color: g.daysToOrder < 0 ? C.danger : C.text })
  } else if (d.owe.length) {
    line(right, 'Update', { size: 12, color: C.muted, bold: true })
    line(right, d.owe.map((o) => o.name).join(', '), { size: 12 })
  }
  right.addSpacer()
}

async function run() {
  const w = new ListWidget()
  w.backgroundColor = C.bg
  w.url = BASE_URL
  w.refreshAfterDate = new Date(Date.now() + 30 * 60 * 1000)
  const family = config.widgetFamily || 'medium'
  try {
    const d = await load()
    if (d.error) throw new Error(d.error)
    if (family.startsWith('accessory')) accessory(w, d)
    else if (family === 'small') small(w, d)
    else medium(w, d)
  } catch (e) {
    line(w, 'Second Brain', { bold: true })
    line(w, `Couldn't load: ${e.message}`, { size: 11, color: C.muted, lines: 3 })
  }
  if (config.runsInWidget) Script.setWidget(w)
  else await w.presentMedium()
  Script.complete()
}

await run()
