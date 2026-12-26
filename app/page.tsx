import { Home, type Shelf } from '@/components/Home'
import { Mast } from '@/components/Mast'
import { db } from '@/lib/db'
import samples from '@/lib/samples.json'
import scans from '@/lib/scans.json'
import { SAMPLE_BOOK } from '@/lib/sample-book'
import { currentReader } from '@/lib/session'
import { uiLanguage } from '@/lib/ui'

export default async function Page({ searchParams }: { searchParams: Promise<{ after?: string }> }) {
  const [ui, reader, { after }] = await Promise.all([uiLanguage(), currentReader(), searchParams])
  const rows = reader ? await db()`
    select p.id, p.status, p.language, p.book_title, p.sample_id, b.public_id, b.title, (select s.text from sentences s where s.page_id = p.id order by s.position limit 1) as first,
      (select count(*)::int from notes n where n.publication_id = b.id) as notes
    from pages p left join publications b on b.page_id = p.id where p.reader_id = ${reader} order by p.created_at desc limit 30` : []
  return (
    <>
      <Mast ui={ui} />
      <Home
        samples={samples.map(({ id, lang, title, author, text, sourceUrl }) => ({ id, lang, title, author, text, sourceUrl }))}
        scans={scans.map(({ id, lang }) => ({ id, lang }))}
        shelf={rows as Shelf[]} previousId={after ?? null} sampleBook={SAMPLE_BOOK} startIn={ui === 'en' ? 'hi-IN' : `${ui}-IN`}
      />
    </>
  )
}
