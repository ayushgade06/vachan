import type { Metadata } from 'next'
import Link from 'next/link'
import { cache } from 'react'
import { Mast } from '@/components/Mast'
import { Player } from '@/components/Player'
import { forPlayer, publication } from '@/lib/listen'
import { canTalk } from '@/lib/sarvam'
import { uiLanguage, words } from '@/lib/ui'

const find = cache(publication)
type Props = { params: Promise<{ publicId: string }> }
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await find((await params).publicId)
  // The link is for the people it is sent to, so search engines are asked to leave it out.
  return { title: p?.title ?? 'Vachan', description: p ? [p.book_title, p.author].filter(Boolean).join(', ') : undefined, robots: { index: false } }
}
export const viewport = { themeColor: '#000000' }

export default async function Page({ params }: Props) {
  const { publicId } = await params
  const [p, ui, t] = await Promise.all([find(publicId), uiLanguage(), words()])
  return (
    <>
      <Mast ui={ui} listen />
      {p ? (
        <Player {...forPlayer(p)} ui={ui} talk={canTalk()} />
      ) : (
        <main className="listen" id="main"><h1>{t['listen.gone']}</h1><Link className="btn solid" href="/">{t['listen.readOne']}</Link></main>
      )}
    </>
  )
}
