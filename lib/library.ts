// What anyone may find. A page is here only because its reader ticked it, and a club's book only if the host and every reader did.
import { db } from './db.ts'
import { isLang, type Lang } from './languages.ts'

export type Entry = { kind: 'page' | 'club'; id: string; title: string; book: string; author: string; language: Lang; reader: string; synthetic: boolean; minutes: number; pages: number; checked: boolean; name: string }
export async function library(q: { language?: string; title?: string }): Promise<Entry[]> {
  const language = isLang(q.language) ? q.language : null, like = q.title?.trim() ? `%${q.title.trim().slice(0, 80).replace(/[\\%_]/g, '\\$&')}%` : null
  const sql = db()
  const [clubs, pages] = await Promise.all([
    sql`select 'club' as kind, c.public_id as id, c.title, c.title as book, c.author, c.language, '' as reader, c.example as synthetic, c.name, x.pages, x.seconds, false as checked
      from clubs c, lateral (select count(b.id)::int as pages, coalesce(sum(b.seconds), 0) as seconds, bool_and(b.listed and b.hidden_at is null) as agreed from club_pages s join publications b on b.page_id = s.page_id where s.club_id = c.id) x
      where c.hidden_at is null and x.pages > 0 and (c.example or (c.listed and x.agreed)) and (${language}::text is null or c.language = ${language}) and (${like}::text is null or c.title ilike ${like} or c.author ilike ${like} or c.name ilike ${like})
      order by c.example, c.created_at desc limit 50`,
    // The two sample pages are read by a computer voice. The example club's pages are inside its book.
    sql`select 'page' as kind, b.public_id as id, b.title, p.book_title as book, p.author, p.language, b.reader_name as reader, b.synthetic, '' as name, 1 as pages, b.seconds,
        exists (select 1 from ears e where e.publication_id = b.id and e.sentence is null and e.settled_at is null) and not exists (select 1 from ears e where e.publication_id = b.id and e.sentence is not null and e.settled_at is null) as checked
      from publications b join pages p on p.id = b.page_id
      where b.hidden_at is null and (b.listed or (b.synthetic and not exists (select 1 from club_pages s where s.page_id = p.id))) and (${language}::text is null or p.language = ${language}) and (${like}::text is null or b.title ilike ${like} or p.book_title ilike ${like} or p.author ilike ${like})
      order by b.synthetic, b.created_at desc limit 100`,
  ])
  return [...clubs, ...pages].map(({ seconds, ...e }) => ({ ...e, minutes: Math.max(1, Math.round(Number(seconds) / 60)) }) as Entry)
}
