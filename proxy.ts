import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { COOKIE, authEnabled, validSession } from './lib/auth'

// Sends you to /login when APP_PASSWORD is set and you're not signed in.
// API routes check their own auth (cookie or bearer token), so they're skipped here.
export async function proxy(req: NextRequest) {
  if (!authEnabled()) return NextResponse.next()
  if (await validSession(req.cookies.get(COOKIE)?.value)) return NextResponse.next()
  const url = req.nextUrl.clone()
  url.pathname = '/login'
  url.search = ''
  return NextResponse.redirect(url)
}

export const config = {
  matcher: ['/((?!api|login|_next/static|_next/image|sw.js|manifest.webmanifest|icons|favicon.ico|apple-touch-icon.png).*)'],
}
