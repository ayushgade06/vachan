import type { Metadata } from 'next'
import Link from 'next/link'
import { Mast } from '@/components/Mast'
import { NewClub } from '@/components/NewClub'
import { sampleBooks } from '@/lib/clubs'
import type { Lang } from '@/lib/languages'
import { nameOf } from '@/lib/people'
import { EXAMPLE_CLUB } from '@/lib/sample-book'
import { currentReader } from '@/lib/session'
import { uiLanguage, words } from '@/lib/ui'

export const metadata: Metadata = { title: 'Read a book together' }

export default async function Page() {
  const [ui, t, name] = await Promise.all([uiLanguage(), words(), currentReader().then(nameOf)])
  return (
    <>
      <Mast ui={ui} />
      <main className="plainpage" id="main">
        <div className="stack">
          <h1 className="big">{t['club.newTitle']}</h1>
          <p>{t['club.newLead']}</p>
          <p><Link href={`/club/${EXAMPLE_CLUB}`}>{t['home.clubExample']}</Link></p>
          <p><Link href="/class">{t['class.have']}</Link></p>
        </div>
        <NewClub books={sampleBooks()} language={ui === 'en' ? 'hi-IN' : `${ui}-IN` as Lang} name={name} />
      </main>
    </>
  )
}
