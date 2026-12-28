import type { Metadata } from 'next'
import { Mast } from '@/components/Mast'
import { Requests } from '@/components/Requests'
import { db } from '@/lib/db'
import type { Lang } from '@/lib/languages'
import { nameOf } from '@/lib/people'
import { requestsFor } from '@/lib/requests'
import { currentReader } from '@/lib/session'
import { uiLanguage, words } from '@/lib/ui'

export const metadata: Metadata = { title: 'Pages that need a reader', description: 'Ask for a page or a book to be read aloud, or read one that somebody is waiting for.' }

export default async function Page() {
  const [ui, t, reader] = await Promise.all([uiLanguage(), words(), currentReader()])
  const [list, name, clubs] = await Promise.all([requestsFor(reader), nameOf(reader), db()`select c.public_id as id, c.name from clubs c join members m on m.club_id = c.id where m.reader_id = ${reader} and m.removed_at is null and c.ended_at is null order by m.joined_at desc`])
  return (
    <>
      <Mast ui={ui} />
      <main className="plainpage" id="main">
        <div className="stack"><h1 className="big">{t['wish.page']}</h1><p>{t['wish.lead']}</p></div>
        <Requests initial={list} language={ui === 'en' ? 'hi-IN' : `${ui}-IN` as Lang} name={name} clubs={clubs as { id: string; name: string }[]} />
      </main>
    </>
  )
}
