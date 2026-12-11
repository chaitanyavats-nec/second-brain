import * as webpush from 'web-push'
import { DB } from './types'

const PUB = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY
const PRIV = process.env.VAPID_PRIVATE_KEY
const SUBJECT = process.env.VAPID_SUBJECT || 'mailto:me@example.com'

export const pushEnabled = Boolean(PUB && PRIV)

if (pushEnabled) webpush.setVapidDetails(SUBJECT, PUB!, PRIV!)

export interface PushMessage {
  title: string
  body: string
  url?: string
  tag?: string
}

/** Sends to every saved device. Removes subscriptions the browser has revoked. */
export async function sendPush(db: DB, msg: PushMessage): Promise<number> {
  if (!pushEnabled) return 0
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
