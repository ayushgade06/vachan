import type { Metadata, Viewport } from 'next'
import { headers } from 'next/headers'
import type { ReactNode } from 'react'
import { WordsProvider } from '@/components/client'
import { dictionary } from '@/lib/i18n'
import { tag } from '@/lib/languages'
import { uiLanguage } from '@/lib/ui'
import { fonts } from './fonts'
import './globals.css'

const site = process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : 'http://localhost:3000'
export const metadata: Metadata = {
  metadataBase: new URL(site),
  title: { default: 'Vachan: read a page aloud for someone who can’t see it', template: '%s | Vachan' },
  description: 'Read a printed page aloud. Vachan finds the words that differ, helps you fix them in your own voice, and makes a talking book for blind listeners. In ten Indian languages.',
  openGraph: { type: 'website', siteName: 'Vachan' },
}
export const viewport: Viewport = { themeColor: '#f4f6f5', width: 'device-width', initialScale: 1 }

export default async function RootLayout({ children }: { children: ReactNode }) {
  await headers() // every page carries a fresh nonce, so none is built ahead of time
  const lang = await uiLanguage()
  return (
    <html lang={tag(lang)} className={fonts}>
      <body><WordsProvider words={dictionary(lang)}>{children}</WordsProvider></body>
    </html>
  )
}
