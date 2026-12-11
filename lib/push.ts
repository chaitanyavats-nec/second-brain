import * as webpush from 'web-push'
import { DB } from './types'

// Env values pasted into a dashboard often pick up quotes, spaces or a trailing "=". Clean them.
const clean = (v?: string) => (v || '').trim().replace(/^["']|["']$/g, '').replace(/=+$/, '').trim()
const PUB = clean(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY)
const PRIV = clean(process.env.VAPID_PRIVATE_KEY)
const SUBJECT = clean(process.env.VAPID_SUBJECT) || 'mailto:me@example.com'

// Set up lazily and never throw at import time: a bad key must not break the build.
let ready: boolean | null = null
function setup(): boolean {
  if (ready !== null) return ready
  ready = false
  if (!PUB || !PRIV) return ready
  try {
    webpush.setVapidDetails(SUBJECT, PUB, PRIV)
    ready = true
  } catch (e) {
    console.error('[push] VAPID keys are invalid, push is off:', (e as Error).message)
  }
  return ready
}

export const pushEnabled = Boolean(PUB && PRIV)
export const vapidPublicKey = PUB

export interface PushMessage {
  title: string
  body: string
  url?: string
  tag?: string
}

/** Sends to every saved device. Removes subscriptions the browser has revoked. */
export async function sendPush(db: DB, msg: PushMessage): Promise<number> {
  if (!setup()) return 0
  let sent = 0
  const dead: string[] = []
  for (const sub of db.pushSubs) {
    try {
      await webpush.sendNotification(sub, JSON.stringify(msg))
      sent++
    } catch (e: unknown) {
      const code = (e as { statusCode?: number }).statusCode
      if (code === 404 || code === 410) dead.push(sub.endpoint)
      else console.error('[push] failed:', (e as Error).message)
    }
  }
  if (dead.length) db.pushSubs = db.pushSubs.filter((s) => !dead.includes(s.endpoint))
  return sent
}
