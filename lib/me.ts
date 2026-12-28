// A reader's own numbers. Nobody else is ever shown them.
import { sampleBooks } from './clubs.ts'
import { db, type TimelineItem } from './db.ts'
import type { Lang } from './languages.ts'

/** Words that match the page, for each minute of the reader's own voice. Too little sound gives no number. */
export function pace(timeline: TimelineItem[], right: Record<string, number>): number | null {
  const own = timeline.filter((x) => !x.repaired && !x.computer), seconds = own.reduce((n, x) => n + x.end - x.start, 0)
  return seconds >= 15 ? Math.round((own.reduce((n, x) => n + (right[x.id] ?? 0), 0) * 60) / seconds) : null
}
/** The last page beside the average of the ones before it. */
export const against = (newestFirst: (number | null)[]) => {
  const [now, ...past] = newestFirst.filter((n) => n !== null)
  return now === undefined ? null : { now, before: past.length ? Math.round(past.reduce((a, b) => a + b, 0) / past.length) : null }
}

export type Facts = { pages: number; heard: number; languages: number; samples: string[]; answered: boolean; clubBook: boolean }
export const BADGES = ['page', 'heard', 'book', 'languages', 'request', 'club'] as const
/** Six firsts, each worked out from what is stored. A book here means one with more than one page. */
export const badges = (f: Facts, books = sampleBooks().map((b) => b.pages)): Record<(typeof BADGES)[number], boolean> => ({
  page: f.pages > 0, heard: f.heard > 0, book: books.some((b) => b.length > 1 && b.every((id) => f.samples.includes(id))), languages: f.languages >= 3, request: f.answered, club: f.clubBook,
})

export async function mine(reader: string) {
  const sql = db(), year = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }).slice(0, 4)
  const [pages, [sums]] = await Promise.all([
    sql`select p.sample_id, p.language, b.seconds, b.listens, to_char(b.created_at at time zone 'Asia/Kolkata', 'YYYY') as year from publications b join pages p on p.id = b.page_id where p.reader_id = ${reader} and not b.synthetic order by b.created_at desc`,
    sql`select (select count(distinct (s.created_at at time zone 'Asia/Kolkata')::date)::int from segments s join pages p on p.id = s.page_id where p.reader_id = ${reader}) as days,
      (select count(*)::int from recaps r join pages p on p.id = r.page_id, jsonb_array_elements(r.points) x where p.reader_id = ${reader} and (x->>'covered')::boolean) as points,
      (select count(*)::int from mismatches m join sentences s on s.id = m.sentence_id join pages p on p.id = s.page_id where p.reader_id = ${reader} and m.resolution is not null)
        + (select count(*)::int from slips l join sentences s on s.id = l.sentence_id join pages p on p.id = s.page_id where p.reader_id = ${reader} and l.settled_at is not null) as words,
      exists (select 1 from requests q join pages p on p.id = q.page_id join publications b on b.page_id = p.id where p.reader_id = ${reader} and q.reader_id <> ${reader}) as answered,
      exists (select 1 from clubs c join members m on m.club_id = c.id and m.reader_id = ${reader} and m.removed_at is null where not c.example
        and exists (select 1 from club_pages s join pages p on p.id = s.page_id where s.club_id = c.id and p.reader_id = ${reader})
        and not exists (select 1 from club_pages s left join publications b on b.page_id = s.page_id where s.club_id = c.id and b.id is null)) as club_book`,
  ])
  // Pace needs the words of each page, so it looks at the last ten only.
  const recent = await sql`select b.timeline, (select jsonb_object_agg(s.id, (select count(*) from jsonb_array_elements(s.reading) w where w->>'st' = 'ok')) from sentences s where s.page_id = p.id) as right
    from publications b join pages p on p.id = b.page_id where p.reader_id = ${reader} and not b.synthetic order by b.created_at desc limit 10`
  const min = (list: typeof pages) => Math.ceil(list.reduce((n, p) => n + p.seconds, 0) / 60), languages = [...new Set(pages.map((p) => p.language as Lang))], now = pages.filter((p) => p.year === year)
  return {
    pages: pages.length, minutes: min(pages), days: sums.days as number, points: sums.points as number, words: sums.words as number, languages,
    pace: against(recent.map((r) => pace(r.timeline as TimelineItem[], (r.right ?? {}) as Record<string, number>))),
    year: { year, pages: now.length, minutes: min(now) },
    badges: badges({ pages: pages.length, heard: pages.reduce((n, p) => n + p.listens, 0), languages: languages.length, samples: pages.map((p) => p.sample_id).filter(Boolean), answered: sums.answered, clubBook: sums.club_book }),
  }
}
