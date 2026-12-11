import { NextResponse } from 'next/server'
import { apiAuthorized } from '@/lib/auth'
import { mutate } from '@/lib/db'
import { addDays, nowHourMinute, todayISO } from '@/lib/dates'
import { giftsToOrder, habitActiveToday, logStatus, reachOut, topThree, syncEventSteps } from '@/lib/logic'
import { sendPush, pushEnabled } from '@/lib/push'

export const dynamic = 'force-dynamic'

const MORNING = process.env.MORNING_DIGEST_TIME || '08:00'

function minutes(hhmm: string) {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + (m || 0)
}

/**
 * GET /api/cron/nudges — run by a scheduler (Vercel Cron daily, or cron-job.org hourly).
 * - Morning digest once a day after MORNING_DIGEST_TIME.
 * - Habit nudges at each habit's own time (needs an hourly scheduler to be timely).
 * Each nudge is sent at most once a day.
 */
export async function GET(req: Request) {
  if (!(await apiAuthorized(req))) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!pushEnabled) return NextResponse.json({ ok: false, error: 'Push not configured (VAPID keys missing)' })
  const today = todayISO()
  const now = minutes(nowHourMinute())

  const sent = await mutate(async (db) => {
    const log: string[] = []
    syncEventSteps(db, today) // roll yearly events over and create steps as they come near
    const already = (k: string) => db.settings.sentNudges.includes(k)
    const mark = (k: string) => db.settings.sentNudges.push(k)

    const digestKey = `digest:${today}`
    if (!already(digestKey) && now >= minutes(MORNING)) {
      const { top } = topThree(db, today)
      const habits = db.habits.filter((h) => habitActiveToday(db, h, today))
      const gifts = giftsToOrder(db, today).filter((g) => g.daysToOrder <= 3)
      const owe = db.people.filter((p) => p.oweUpdate)
      const reach = reachOut(db, today)
      const bits: string[] = []
      if (top.length) bits.push(`Top: ${top.map((t) => t.title).join(', ')}`)
      if (habits.length) bits.push(`${habits.length} habit${habits.length > 1 ? 's' : ''}`)
      if (gifts.length) bits.push(`Order: ${gifts.map((g) => g.event.gift?.idea || g.event.title).join(', ')}`)
      if (owe.length) bits.push(`Update ${owe.map((p) => p.name).join(', ')}`)
      if (reach.length) bits.push(`Call ${reach.map((r) => r.person.name).join(', ')}`)
      if (bits.length) {
        const n = await sendPush(db, { title: 'Your day', body: bits.join(' · '), url: '/', tag: 'digest' })
        log.push(n ? 'digest' : 'digest (no devices subscribed)')
      }
      mark(digestKey)
    }

    for (const h of db.habits) {
      if (!h.nudgeTime || !habitActiveToday(db, h, today) || logStatus(db, h.id, today)) continue
      const key = `habit:${h.id}:${today}`
      const due = minutes(h.nudgeTime)
      if (already(key) || now < due || now - due > 180) continue
      if (!db.pushSubs.length) continue
      await sendPush(db, { title: h.name, body: 'Tap to check it off.', url: '/plan?view=habits', tag: `habit-${h.id}` })
      mark(key)
      log.push(`habit:${h.name}`)
    }

    // Reminders: tasks marked as reminders, due at their planned day + time
    for (const t of db.tasks) {
      if (!t.reminder || t.status === 'done' || t.planned !== today || !t.time) continue
      const key = `reminder:${t.id}:${today}`
      const due = minutes(t.time)
      if (already(key) || now < due || now - due > 180) continue
      if (!db.pushSubs.length) continue
      await sendPush(db, { title: 'Reminder', body: t.title, url: '/plan', tag: `reminder-${t.id}` })
      mark(key)
      log.push(`reminder:${t.title}`)
    }

    // Forget markers older than 3 days
    const keep = [today, addDays(today, -1), addDays(today, -2)]
    db.settings.sentNudges = db.settings.sentNudges.filter((k) => keep.some((d) => k.endsWith(d)))
    return log
  })

  return NextResponse.json({ ok: true, sent })
}
