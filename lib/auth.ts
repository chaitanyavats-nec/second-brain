// Single-user auth.
// - Pages: a cookie set after entering APP_PASSWORD on /login.
// - Shortcuts / Scriptable / cron: "Authorization: Bearer <API_TOKEN>".
// If APP_PASSWORD is not set (local dev), everything is open.

export const COOKIE = 'sb_session'

async function hmac(secret: string, msg: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(msg))
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

export function authEnabled(): boolean {
  return Boolean(process.env.APP_PASSWORD)
}

export async function sessionToken(): Promise<string> {
  return hmac(process.env.APP_PASSWORD || '', 'second-brain-session-v1')
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let r = 0
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return r === 0
}

export async function validSession(cookieValue: string | undefined): Promise<boolean> {
  if (!authEnabled()) return true
  if (!cookieValue) return false
  return safeEqual(cookieValue, await sessionToken())
}

export function validBearer(header: string | null): boolean {
  const tokens = [process.env.API_TOKEN, process.env.CRON_SECRET].filter(Boolean) as string[]
  if (!tokens.length) return !authEnabled()
  const got = (header || '').replace(/^Bearer\s+/i, '').trim()
  return tokens.some((t) => safeEqual(got, t))
}

/** For API routes: accept either the browser session cookie or the bearer token. */
export async function apiAuthorized(req: Request): Promise<boolean> {
  if (validBearer(req.headers.get('authorization'))) return true
  const cookie = req.headers.get('cookie') || ''
  const m = cookie.match(new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`))
  return validSession(m?.[1])
}
