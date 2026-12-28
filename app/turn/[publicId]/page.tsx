import { Headphones } from 'lucide-react'
import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Mast } from '@/components/Mast'
import { Turn } from '@/components/Turn'
import { db } from '@/lib/db'
import { fill } from '@/lib/i18n-client'
import { tag } from '@/lib/languages'
import { publication } from '@/lib/listen'
import { uiLanguage, words } from '@/lib/ui'

type Props = { params: Promise<{ publicId: string }> }
export const metadata: Metadata = { title: 'Your turn', description: 'I read this page aloud for someone who can’t see. Now you.', robots: { index: false } }

export default async function Page({ params }: Props) {
  const { publicId } = await params
  const [p, ui, t] = await Promise.all([publication(publicId), uiLanguage(), words()])
  if (!p) notFound()
  const [first] = await db()`select text from sentences where page_id = ${p.page_id} order by position limit 1`
  return (
    <>
      <Mast ui={ui} />
      <main className="plainpage" id="main">
        <div className="stack">
          <h1 className="big">{t['turn.title']}</h1>
          <p>{p.reader_name ? fill(t['turn.by'], { name: p.reader_name }) : t['turn.friend']} {t['turn.lead']}</p>
        </div>
        <div className="stack"><p className="credit" lang={tag(p.language)}><span><b>{p.title}</b> {[p.book_title, p.author].filter(Boolean).join(', ')}</span></p><p className="book" lang={tag(p.language)}>{first?.text}</p></div>
        <div className="foot" style={{ justifyContent: 'flex-start' }}><Turn of={publicId} /><Link className="btn" href={`/listen/${publicId}`}><Headphones aria-hidden />{t['turn.hear']}</Link></div>
      </main>
    </>
  )
}
