import type { Metadata, Viewport } from 'next'
import { JetBrains_Mono } from 'next/font/google'
import '@tabler/icons-webfont/dist/tabler-icons.min.css'
import './globals.css'
import BottomNav from '@/components/BottomNav'
import SWRegister from '@/components/SWRegister'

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
  themeColor: '#e3e2e7',
  colorScheme: 'light',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={mono.variable}>
      <body>
        {children}
        <BottomNav />
        <SWRegister />
      </body>
    </html>
  )
}
