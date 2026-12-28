import type { MetadataRoute } from 'next'

/** Lets a phone keep Vachan on its home screen. */
export default (): MetadataRoute.Manifest => ({
  name: 'Vachan: read aloud for someone who can’t see', short_name: 'Vachan', start_url: '/', display: 'standalone',
  background_color: '#f4f6f5', theme_color: '#f4f6f5',
  icons: [{ src: '/help/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: '/help/icon-512.png', sizes: '512x512', type: 'image/png' }, { src: '/help/icon-full.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }],
})
