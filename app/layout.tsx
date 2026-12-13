import type { Metadata, Viewport } from 'next'
import { JetBrains_Mono } from 'next/font/google'
import '@tabler/icons-webfont/dist/tabler-icons.min.css'
import './globals.css'
import BottomNav from '@/components/BottomNav'
import SWRegister from '@/components/SWRegister'
import SwipeNav from '@/components/SwipeNav'
import Toaster from '@/components/Toaster'
import { Suspense } from 'react'
import { cookies } from 'next/headers'
import Sidebar from '@/components/Sidebar'

const mono = JetBrains_Mono({ subsets: ['latin'], weight: ['400', '500', '700'], variable: '--font-mono' })

export const metadata: Metadata = {
  title: 'Second Brain',
  description: 'People, tasks, habits and gifts in one place.',
  appleWebApp: { capable: true, title: 'Brain', statusBarStyle: 'default' },
  icons: {
    icon: [{ url: '/favicon.ico', sizes: 'any' }, { url: '/icons/icon-192.png', type: 'image/png', sizes: '192x192' }],
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180' }],
  },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#e3e2e7' },
    { media: '(prefers-color-scheme: dark)', color: '#121018' },
  ],
  colorScheme: 'light dark',
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const t = (await cookies()).get('theme')?.value
  const theme = t === 'light' || t === 'dark' ? t : 'system'
  return (
    <html lang="en" className={mono.variable} data-theme={theme === 'system' ? undefined : theme}>
      <body>
        {children}
        <Toaster />
        <Suspense fallback={null}>
          <SwipeNav />
        </Suspense>
        <Sidebar initialTheme={theme} />
        <BottomNav />
        <SWRegister />
      </body>
    </html>
  )
}
