import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  experimental: {
    // Keep visited tabs in the client router cache so switching back is instant.
    // Every save calls revalidatePath, which clears this, so data never goes stale after an edit.
    staleTimes: { dynamic: 60, static: 300 },
  },
  async headers() {
    return [
      {
        source: '/sw.js',
        headers: [
          { key: 'Content-Type', value: 'application/javascript; charset=utf-8' },
          { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
        ],
      },
    ]
  },
}

export default nextConfig
