import type { NextConfig } from 'next'

export default {
  serverExternalPackages: ['ffmpeg-static'],
  // The encoder is a program, not a module, so it has to be named for the deployment. So do the sample scans.
  outputFileTracingIncludes: { '/api/**': ['./node_modules/ffmpeg-static/ffmpeg*', './public/scans/*.jpg'] },
  poweredByHeader: false,
  headers: async () => [{
    source: '/(.*)',
    headers: [
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      { key: 'Permissions-Policy', value: 'microphone=(self), camera=(self), geolocation=(), payment=()' },
      { key: 'Strict-Transport-Security', value: 'max-age=31536000' },
    ],
  }],
} satisfies NextConfig
