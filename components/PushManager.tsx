'use client'

import { useEffect, useState, useTransition } from 'react'
import { removePushSub, savePushSub, testPush } from '@/app/actions'
import type { PushSub } from '@/lib/types'

function urlBase64ToUint8Array(base64String: string) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4)
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/')
  const raw = window.atob(base64)
  const out = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; ++i) out[i] = raw.charCodeAt(i)
  return out
}

export default function PushManager({ publicKey }: { publicKey?: string }) {
  const [supported, setSupported] = useState<boolean | null>(null)
  const [standalone, setStandalone] = useState(true)
  const [sub, setSub] = useState<PushSubscription | null>(null)
  const [msg, setMsg] = useState('')
  const [pending, start] = useTransition()

  useEffect(() => {
    const ok = 'serviceWorker' in navigator && 'PushManager' in window
    setSupported(ok)
    setStandalone(window.matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true)
    if (ok) navigator.serviceWorker.ready.then((r) => r.pushManager.getSubscription()).then(setSub).catch(() => {})
  }, [])

  if (!publicKey) return <p className="small muted">Add VAPID keys to your .env to turn on notifications (see README).</p>
  if (supported === null) return null
  if (!supported)
    return (
      <p className="small muted">
        {standalone ? 'This browser can’t do push notifications.' : 'On iPhone: tap Share → Add to Home Screen, open the app from there, then turn on notifications here.'}
      </p>
    )

  const enable = () =>
    start(async () => {
      try {
        const reg = await navigator.serviceWorker.ready
        const s = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(publicKey) })
        setSub(s)
        await savePushSub(JSON.parse(JSON.stringify(s)) as PushSub)
        setMsg('Notifications on.')
      } catch (e) {
        setMsg(`Couldn’t turn on notifications: ${(e as Error).message}`)
      }
    })

  const disable = () =>
    start(async () => {
      if (sub) {
        await removePushSub(sub.endpoint)
        await sub.unsubscribe()
      }
      setSub(null)
      setMsg('Notifications off on this device.')
    })

  return (
    <div className="stack">
      <div className="row">
        {sub ? (
          <>
            <span className="grow small">On for this device</span>
            <button className="btn small" disabled={pending} onClick={() => start(async () => setMsg(await testPush()))}>
              Send test
            </button>
            <button className="btn small ghost" disabled={pending} onClick={disable}>
              Turn off
            </button>
          </>
        ) : (
          <button className="btn primary block" disabled={pending} onClick={enable}>
            Turn on notifications
          </button>
        )}
      </div>
      {msg && <p className="small muted" style={{ margin: 0 }}>{msg}</p>}
    </div>
  )
}
