import type { MetadataRoute } from 'next'

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Second Brain',
    short_name: 'Brain',
    description: 'People, tasks, habits and gifts in one place.',
    start_url: '/',
    display: 'standalone',
    background_color: '#e3e2e7',
    theme_color: '#e3e2e7',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: [{ name: 'Quick add', url: '/add' }],
  }
}
