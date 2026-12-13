// Second Brain widget for Scriptable (iOS).
// One script, every size: small, medium, large and the lock screen.
// Setup: run it once inside Scriptable. It asks for your app's address and API token
// and keeps them in the iPhone keychain. Then add a Scriptable widget and pick this script.

const KEY_URL = 'secondbrain.url'
const KEY_TOKEN = 'secondbrain.token'
const CACHE = 'secondbrain-widget.json'

// ---------- look: the app's one year style ----------
const C = {
  bg: Color.dynamic(new Color('#e3e2e7'), new Color('#121018')),
  ink: Color.dynamic(new Color('#2a17d6'), new Color('#8f80ff')),
  ink2: Color.dynamic(new Color('#2a17d6', 0.6), new Color('#8f80ff', 0.65)),
  track: Color.dynamic(new Color('#2a17d6', 0.15), new Color('#8f80ff', 0.18)),
  pill: Color.dynamic(new Color('#d8d4f5'), new Color('#2a2640')),
  panel: Color.dynamic(new Color('#2a17d6'), new Color('#8f80ff')),
  onPanel: Color.dynamic(Color.white(), new Color('#121018')),
  danger: Color.dynamic(new Color('#b3261e'), new Color('#ff8f7a')),
  dangerBg: Color.dynamic(new Color('#f6d3cd'), new Color('#3d1f1b')),
}
const mono = (size, bold = false) => (bold ? Font.boldMonospacedSystemFont(size) : Font.regularMonospacedSystemFont(size))

// Tabler names used in the app, mapped to the nearest SF Symbol.
const SYMBOL = {
  'circle-check': 'checkmark.circle', droplet: 'drop', barbell: 'dumbbell', run: 'figure.run', walk: 'figure.walk', bike: 'bicycle',
  book: 'book', music: 'music.note', leaf: 'leaf', salad: 'carrot', apple: 'applelogo', moon: 'moon', bed: 'bed.double', sun: 'sun.max',
  language: 'character.bubble', pencil: 'pencil', heart: 'heart', pill: 'pills', brain: 'brain', 'device-mobile-off': 'iphone.slash',
  'coffee-off': 'cup.and.saucer', tooth: 'mouth', yoga: 'figure.yoga', meditation: 'figure.mind.and.body',
}
const MOOD_SYMBOL = ['', 'cloud.rain', 'cloud', 'minus.circle', 'sun.min', 'sun.max']

// ---------- settings ----------
async function settings(forceAsk = false) {
  let url = Keychain.contains(KEY_URL) ? Keychain.get(KEY_URL) : ''
  let token = Keychain.contains(KEY_TOKEN) ? Keychain.get(KEY_TOKEN) : ''
  if ((url && token && !forceAsk) || config.runsInWidget) return { url, token }
  const a = new Alert()
  a.title = 'Second Brain widget'
  a.message = 'Your app address and the API_TOKEN from your Vercel settings.'
  a.addTextField('https://your-app.vercel.app', url)
  a.addSecureTextField('API token', token)
  a.addAction('Save')
  a.addCancelAction('Cancel')
  if ((await a.present()) === -1) return { url, token }
  url = a.textFieldValue(0).trim().replace(/\/+$/, '')
  if (url && !/^https?:\/\//.test(url)) url = 'https://' + url
  token = a.textFieldValue(1).trim()
  Keychain.set(KEY_URL, url)
  Keychain.set(KEY_TOKEN, token)
  return { url, token }
}

// ---------- data, with an offline copy ----------
async function load(url, token) {
  const fm = FileManager.local()
  const path = fm.joinPath(fm.cacheDirectory(), CACHE)
  try {
    const req = new Request(`${url}/api/today`)
    req.headers = { Authorization: `Bearer ${token}` }
    req.timeoutInterval = 12
    const json = await req.loadJSON()
    if (!json || !json.widget) throw new Error(json && json.error ? json.error : 'No data')
    fm.writeString(path, JSON.stringify(json.widget))
    return { data: json.widget, stale: false }
  } catch (e) {
    if (fm.fileExists(path)) return { data: JSON.parse(fm.readString(path)), stale: true }
    return { error: String(e.message || e) }
  }
}

// ---------- drawing helpers ----------
function ring(size, rings, centerText, onDark = false) {
  // rings: [{ pct, color, width, inset }]
  const dc = new DrawContext()
  dc.size = new Size(size, size)
  dc.opaque = false
  dc.respectScreenScale = true
  for (const r of rings) {
    const rad = size / 2 - r.inset - r.width / 2
    const arc = (from, to, color) => {
      const steps = Math.max(2, Math.ceil((to - from) * 120))
      const pts = []
      for (let i = 0; i <= steps; i++) {
        const a = -Math.PI / 2 + 2 * Math.PI * (from + ((to - from) * i) / steps)
        pts.push(new Point(size / 2 + rad * Math.cos(a), size / 2 + rad * Math.sin(a)))
      }
      const p = new Path()
      p.addLines(pts)
      dc.addPath(p)
      dc.setStrokeColor(color)
      dc.setLineWidth(r.width)
      dc.strokePath()
    }
    arc(0, 1, r.track)
    if (r.pct > 0) arc(0, Math.min(1, r.pct), r.color)
  }
  if (centerText) {
    dc.setFont(mono(size * 0.2, true))
    dc.setTextColor(onDark ? Color.white() : C.ink)
    dc.setTextAlignedCenter()
    dc.drawTextInRect(centerText, new Rect(0, size / 2 - size * 0.13, size, size * 0.3))
  }
  return dc.getImage()
}

const pct = (a, b) => (b ? a / b : 0)
function text(stack, str, size = 12, color = C.ink, opts = {}) {
  const t = stack.addText(String(str))
  t.font = mono(size, opts.bold)
  t.textColor = color
  t.lineLimit = opts.lines || 1
  if (opts.opacity !== undefined) t.textOpacity = opts.opacity
  if (opts.min) t.minimumScaleFactor = opts.min
  return t
}
function symbol(stack, name, size, color = C.ink) {
  const s = SFSymbol.named(name) || SFSymbol.named('circle')
  s.applyFont(Font.systemFont(size))
  const img = stack.addImage(s.image)
  img.imageSize = new Size(size, size)
  img.tintColor = color
  return img
}
function box(stack, done) {
  const img = symbol(stack, done ? 'checkmark.square.fill' : 'square', 13)
  return img
}
function pillText(stack, str, danger = false) {
  const p = stack.addStack()
  p.backgroundColor = danger ? C.dangerBg : C.pill
  p.cornerRadius = 8
  p.setPadding(1, 6, 1, 6)
  text(p, str, 10, danger ? C.danger : C.ink)
}
const shortDate = (iso) => {
  const d = new Date(iso + 'T12:00:00')
  return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric' }).toLowerCase()
}

// ---------- layouts ----------
function small(w, d, url) {
  w.url = `${url}/`
  w.setPadding(12, 12, 12, 12)
  const head = w.addStack()
  text(head, shortDate(d.date), 10, C.ink2)
  head.addSpacer()
  text(head, 'brain', 10, C.ink2)
  w.addSpacer()
  const mid = w.addStack()
  mid.addSpacer()
  const img = mid.addImage(
    ring(
      82,
      [
        { pct: pct(d.tasks.done, d.tasks.total), color: C.ink, track: C.track, width: 7, inset: 0 },
        { pct: pct(d.habits.done, d.habits.total), color: C.ink2, track: C.track, width: 5, inset: 11 },
      ],
      `${d.tasks.done + d.habits.done}/${d.tasks.total + d.habits.total}`,
    ),
  )
  img.imageSize = new Size(82, 82)
  mid.addSpacer()
  w.addSpacer()
  const foot = d.next ? `next ${d.next.time} · ${d.next.title}` : d.tasks.top[0] ? d.tasks.top[0].title : 'nothing due'
  text(w, foot, 10, C.ink, { min: 0.8 })
}

function medium(w, d, url) {
  w.setPadding(14, 14, 14, 14)
  const row = w.addStack()
  row.spacing = 12
  const left = row.addStack()
  left.layoutVertically()
  left.spacing = 6
  left.url = `${url}/plan?view=tasks`
  text(left, "today's top 3", 10, C.ink2)
  if (!d.tasks.top.length) text(left, 'Nothing due. Nice.', 12)
  for (const t of d.tasks.top.slice(0, 3)) {
    const r = left.addStack()
    r.spacing = 6
    r.centerAlignContent()
    box(r, false)
    text(r, t.title, 12, t.late ? C.danger : C.ink)
  }
  left.addSpacer()
  if (d.tasks.more) text(left, `+${d.tasks.more} more`, 10, C.ink2)

  const right = row.addStack()
  right.layoutVertically()
  right.backgroundColor = C.panel
  right.cornerRadius = 14
  right.setPadding(10, 10, 10, 10)
  right.size = new Size(112, 0)
  right.url = `${url}/plan?view=habits`
  text(right, 'habits', 10, C.onPanel, { opacity: 0.75 })
  right.addSpacer(4)
  const dots = right.addStack()
  dots.spacing = 4
  if (!d.habits.items.length) text(dots, 'rest day', 11, C.onPanel)
  for (const h of d.habits.items.slice(0, 5)) symbol(dots, h.done ? 'circle.fill' : h.count ? 'circle.lefthalf.filled' : 'circle', 13, C.onPanel)
  right.addSpacer()
  text(right, 'next', 10, C.onPanel, { opacity: 0.75 })
  text(right, d.next ? `${d.next.time} ${d.next.title}` : 'free', 12, C.onPanel, { min: 0.7 })
}

function large(w, d, url) {
  w.setPadding(16, 16, 16, 16)
  const head = w.addStack()
  head.url = `${url}/`
  text(head, d.greeting, 15, C.ink, { min: 0.7 })
  head.addSpacer()
  text(head, shortDate(d.date), 10, C.ink2)
  w.addSpacer(8)

  // summary strip
  const strip = w.addStack()
  strip.spacing = 10
  strip.centerAlignContent()
  const ringImg = strip.addImage(
    ring(40, [
      { pct: pct(d.tasks.done, d.tasks.total), color: C.ink, track: C.track, width: 5, inset: 0 },
      { pct: pct(d.habits.done, d.habits.total), color: C.ink2, track: C.track, width: 4, inset: 8 },
    ]),
  )
  ringImg.imageSize = new Size(40, 40)
  const nums = strip.addStack()
  nums.layoutVertically()
  text(nums, `tasks ${d.tasks.done}/${d.tasks.total}`, 11)
  text(nums, `habits ${d.habits.done}/${d.habits.total}`, 11, C.ink2)
  strip.addSpacer()
  if (d.next) {
    const n = strip.addStack()
    n.layoutVertically()
    text(n, 'next', 10, C.ink2)
    text(n, `${d.next.time} ${d.next.title}`, 11, C.ink, { min: 0.7 })
    n.size = new Size(130, 0)
  }
  w.addSpacer(10)

  const tasks = w.addStack()
  tasks.layoutVertically()
  tasks.spacing = 7
  tasks.url = `${url}/plan?view=tasks`
  if (!d.tasks.top.length) text(tasks, 'Nothing due today.', 12, C.ink2)
  for (const t of d.tasks.top.slice(0, 3)) {
    const r = tasks.addStack()
    r.spacing = 6
    r.centerAlignContent()
    box(r, false)
    text(r, t.title, 12, C.ink)
    r.addSpacer()
    if (t.label) pillText(r, t.label, t.late)
    else if (t.group) pillText(r, t.group.toLowerCase())
  }

  const extras = []
  if (d.gift) extras.push({ icon: 'gift', text: `${d.gift.title} · ${d.gift.for}`, late: d.gift.late, url: d.gift.personId ? `${url}/people/${d.gift.personId}` : `${url}/` })
  if (d.trip) extras.push({ icon: 'airplane', text: `${d.trip.name} ${d.trip.inDays ? `in ${d.trip.inDays}d` : 'now'}${d.trip.toSort ? ` · ${d.trip.toSort} to sort` : ''}`, url: `${url}/trips/${d.trip.id}` })
  if (extras.length) {
    w.addSpacer(10)
    for (const x of extras.slice(0, 2)) {
      const r = w.addStack()
      r.spacing = 6
      r.centerAlignContent()
      r.url = x.url
      symbol(r, x.icon, 13)
      text(r, x.text, 11)
      r.addSpacer()
      if (x.late) pillText(r, 'late', true)
      w.addSpacer(5)
    }
  }

  w.addSpacer()
  const mood = w.addStack()
  mood.centerAlignContent()
  mood.url = `${url}/mood`
  text(mood, d.mood ? `mood at ${d.mood.time}` : 'how are you?', 10, C.ink2)
  mood.addSpacer()
  for (let m = 1; m <= 5; m++) {
    symbol(mood, MOOD_SYMBOL[m], 15, d.mood && d.mood.mood === m ? C.ink : C.ink2)
    if (m < 5) mood.addSpacer(8)
  }
}

function accessory(w, d, url, fam) {
  w.url = `${url}/`
  if (fam === 'accessoryCircular') {
    const img = w.addImage(
      ring(60, [{ pct: pct(d.habits.done, d.habits.total), color: Color.white(), track: new Color('#ffffff', 0.3), width: 6, inset: 2 }], `${d.habits.done}/${d.habits.total}`, true),
    )
    img.imageSize = new Size(60, 60)
    return
  }
  if (fam === 'accessoryInline') {
    text(w, d.next ? `${d.next.time} ${d.next.title}` : `${d.tasks.total - d.tasks.done} to do · ${d.habits.done}/${d.habits.total} habits`, 12, Color.white())
    return
  }
  // rectangular
  const top = w.addStack()
  symbol(top, 'brain', 11, Color.white())
  top.addSpacer(4)
  text(top, `${d.tasks.done}/${d.tasks.total} tasks · ${d.habits.done}/${d.habits.total} habits`, 11, Color.white(), { min: 0.7 })
  if (d.next) text(w, `${d.next.time} ${d.next.title}`, 13, Color.white(), { bold: true, min: 0.7 })
  else if (d.tasks.top[0]) text(w, d.tasks.top[0].title, 13, Color.white(), { bold: true, min: 0.7 })
  else text(w, 'Nothing due', 13, Color.white())
}

function message(w, title, body) {
  w.setPadding(14, 14, 14, 14)
  text(w, title, 13, C.ink, { bold: true })
  w.addSpacer(4)
  text(w, body, 11, C.ink2, { lines: 4 })
}

// ---------- run ----------
async function build(fam, url, token, res) {
  const w = new ListWidget()
  w.backgroundColor = fam.startsWith('accessory') ? Color.clear() : C.bg
  w.refreshAfterDate = new Date(Date.now() + 15 * 60 * 1000)
  if (!url || !token) message(w, 'Set up Second Brain', 'Open Scriptable and run this script once to add your app address and token.')
  else if (res.error) message(w, 'Can’t reach your brain', res.error === 'Unauthorized' ? 'The token was not accepted. Run the script again to fix it.' : res.error)
  else {
    const d = res.data
    if (fam === 'small') small(w, d, url)
    else if (fam === 'medium') medium(w, d, url)
    else if (fam.startsWith('accessory')) accessory(w, d, url, fam)
    else large(w, d, url)
    if (res.stale && !fam.startsWith('accessory')) {
      w.addSpacer(2)
      text(w, 'offline · last saved copy', 8, C.ink2)
    }
  }
  return w
}

let { url, token } = await settings()
if (config.runsInWidget) {
  const res = url && token ? await load(url, token) : {}
  Script.setWidget(await build(config.widgetFamily || 'medium', url, token, res))
} else {
  // In the app: preview each size, or change the address and token.
  for (;;) {
    const a = new Alert()
    a.title = 'Second Brain widget'
    a.addAction('Preview small')
    a.addAction('Preview medium')
    a.addAction('Preview large')
    a.addAction('Change address or token')
    a.addCancelAction('Done')
    const pick = await a.present()
    if (pick === -1) break
    if (pick === 3) {
      ;({ url, token } = await settings(true))
      continue
    }
    const res = url && token ? await load(url, token) : {}
    const fam = ['small', 'medium', 'large'][pick]
    const w = await build(fam, url, token, res)
    if (fam === 'small') await w.presentSmall()
    else if (fam === 'medium') await w.presentMedium()
    else await w.presentLarge()
  }
}
Script.complete()
