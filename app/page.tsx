import { Home, type Shelf } from '@/components/Home'
import { Mast } from '@/components/Mast'
import { db } from '@/lib/db'
import { due } from '@/lib/due'
import samples from '@/lib/samples.json'
import scans from '@/lib/scans.json'
import { isLang, tag } from '@/lib/languages'
import { SAMPLE_BOOK } from '@/lib/sample-book'
import { currentReader } from '@/lib/session'
import { streak } from '@/lib/streak'
import { uiLanguage } from '@/lib/ui'

export default async function Page({ searchParams }: { searchParams: Promise<{ after?: string; in?: string }> }) {
  const [ui, reader, { after, in: wanted }] = await Promise.all([uiLanguage(), currentReader(), searchParams])
  const sql = db()
  const [rows, days] = reader ? await Promise.all([sql`
    select p.id, p.status, p.language, p.book_title, p.sample_id, b.public_id, b.title, p.created_at, r.created_at as told_at, (select s.text from sentences s where s.page_id = p.id order by s.position limit 1) as first,
      (select count(*)::int from notes n where n.publication_id = b.id) as notes
    from pages p left join publications b on b.page_id = p.id left join recaps r on r.page_id = p.id where p.reader_id = ${reader} order by p.created_at desc limit 30`,
    sql`select distinct to_char(s.created_at at time zone 'Asia/Kolkata', 'YYYY-MM-DD') as day from segments s join pages p on p.id = s.page_id where p.reader_id = ${reader} order by day desc limit 400`]) : [[], []]
  return (
    <>
      <Mast ui={ui} />
      <Home
        samples={samples.map(({ id, lang, title, author, text, sourceUrl, hook }) => ({ id, lang, title, author, text, sourceUrl, hook: hook ? (ui === 'en' ? { lang: 'en', text: hook.en } : { lang: tag(lang), text: hook.own }) : null }))}
        scans={scans.map(({ id, lang }) => ({ id, lang }))}
        shelf={rows.map(({ created_at, told_at, ...p }) => ({ ...p, due: !!told_at && due(new Date(created_at), new Date(told_at)) })) as Shelf[]} previousId={after ?? null} sampleBook={SAMPLE_BOOK} startIn={isLang(wanted) ? wanted : ui === 'en' ? 'hi-IN' : `${ui}-IN`} streak={streak(days.map((d) => d.day))}
      />
    </>
  )
}
