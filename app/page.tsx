import type { ComponentProps } from 'react'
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
  const [rows, days, clubs, [given], ready] = reader ? await Promise.all([sql`
    select p.id, p.status, p.language, p.book_title, p.sample_id, b.public_id, b.title, p.created_at, r.created_at as told_at, (select s.text from sentences s where s.page_id = p.id order by s.position limit 1) as first,
      (select count(*)::int from notes n where n.publication_id = b.id) as notes, (select n.id from notes n where n.publication_id = b.id order by n.created_at desc limit 1) as thanks,
      (select count(distinct e.sentence)::int from ears e where e.publication_id = b.id and e.sentence is not null and e.settled_at is null) as marks,
      (select coalesce(w.name, '') from requests q left join people w on w.reader_id = q.reader_id where q.page_id = p.id) as asked
    from pages p left join publications b on b.page_id = p.id left join recaps r on r.page_id = p.id where p.reader_id = ${reader} order by p.created_at desc limit 30`,
    sql`select distinct to_char(s.created_at at time zone 'Asia/Kolkata', 'YYYY-MM-DD') as day from segments s join pages p on p.id = s.page_id where p.reader_id = ${reader} order by day desc limit 400`,
    sql`select c.public_id as id, c.name, c.title, c.language, (select count(*)::int from club_pages x where x.club_id = c.id) as total, (select count(*)::int from club_pages x join publications b on b.page_id = x.page_id where x.club_id = c.id) as done
      from clubs c join members m on m.club_id = c.id where m.reader_id = ${reader} and m.removed_at is null order by c.ended_at is not null, m.joined_at desc limit 20`,
    sql`select count(*)::int as pages, ceil(coalesce(sum(b.seconds), 0) / 60)::int as minutes, coalesce(sum(b.listens), 0)::int as heard from publications b join pages p on p.id = b.page_id where p.reader_id = ${reader}`,
    sql`select b.public_id as id, r.title from requests r join publications b on b.page_id = r.page_id where r.reader_id = ${reader} order by b.created_at desc limit 3`]) : [[], [], [], [], []]
  return (
    <>
      <Mast ui={ui} />
      <Home
        samples={samples.map(({ id, lang, title, author, text, sourceUrl, hook }) => ({ id, lang, title, author, text, sourceUrl, hook: hook ? (ui === 'en' ? { lang: 'en', text: hook.en } : { lang: tag(lang), text: hook.own }) : null }))}
        scans={scans.map(({ id, lang }) => ({ id, lang }))}
        shelf={rows.map(({ created_at, told_at, ...p }) => ({ ...p, due: !!told_at && due(new Date(created_at), new Date(told_at)) })) as Shelf[]} previousId={after ?? null} sampleBook={SAMPLE_BOOK} startIn={isLang(wanted) ? wanted : ui === 'en' ? 'hi-IN' : `${ui}-IN`} streak={streak(days.map((d) => d.day))} given={(given ?? { pages: 0, minutes: 0, heard: 0 }) as { pages: number; minutes: number; heard: number }} ready={ready as { id: string; title: string }[]} clubs={clubs as ComponentProps<typeof Home>['clubs']}
      />
    </>
  )
}
