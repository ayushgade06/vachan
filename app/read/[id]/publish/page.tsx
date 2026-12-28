import { redirect } from 'next/navigation'
import { Mast } from '@/components/Mast'
import { Publish, type Note } from '@/components/Publish'
import { db, type TimelineItem } from '@/lib/db'
import { nameOf } from '@/lib/people'
import samples from '@/lib/samples.json'
import { unfinished } from '@/lib/publish'
import { readerPage } from '@/lib/reader-page'
import { uiLanguage } from '@/lib/ui'

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const full = await readerPage(id)
  const { page, sentences, takes } = full
  const published = page.status === 'published'
  if (!published) {
    const left = unfinished(full)
    if (page.status !== 'reading' || left.marks || left.unread) redirect(`/read/${id}`)
  }
  const sql = db()
  const [[told], [book], [voice]] = await sql.transaction([
    sql`select 1 from recaps where page_id = ${id}`,
    sql`select id, public_id, repaired_count, listed, reader_name, timeline from publications where page_id = ${id}`,
    sql`select 1 from voices where reader_id = ${page.reader_id} and delete_after > now()`,
  ])
  const notes = book ? await sql`select id, text, translated, language from notes where publication_id = ${book.id} order by created_at desc` : []
  // What others did with this page: marks from a second listener, friends who read it too, and who had asked for it.
  const [marks, turns, [asked], known] = await Promise.all([
    book ? sql`select sentence, count(*)::int as n from ears where publication_id = ${book.id} and sentence is not null and settled_at is null group by sentence order by sentence` : [],
    book ? sql`select b.reader_name as name from pages q join publications b on b.page_id = q.id where q.turn_of = ${book.id} and q.reader_id <> ${page.reader_id}
      union all select b.reader_name from pages me join publications b on b.id = me.turn_of join pages q on q.id = b.page_id where me.id = ${id} and q.reader_id <> ${page.reader_id} limit 20` : [],
    sql`select w.name from requests r left join people w on w.reader_id = r.reader_id where r.page_id = ${id}`,
    nameOf(page.reader_id),
  ])
  const timeline = (book?.timeline ?? []) as TimelineItem[]
  const at = samples.findIndex((s) => s.id === page.sample_id)
  const following = at >= 0 && samples[at + 1]?.title === samples[at].title ? samples[at + 1].id : null
  return (
    <>
      <Mast ui={await uiLanguage()} />
      <Publish id={id} language={page.language} sentences={sentences.length} repaired={book?.repaired_count ?? takes.filter((t) => t.selected && t.source === 'repaired').length}
        recap={!!told} publicId={published ? book?.public_id ?? null : null} listed={!!book?.listed} name={book?.reader_name ?? known}
        marks={marks.flatMap((m) => (timeline[m.sentence] ? [{ sentence: m.sentence as number, id: timeline[m.sentence].id, text: timeline[m.sentence].text }] : []))}
        turns={turns.map((x) => x.name as string)} asked={asked ? (asked.name as string | null) ?? '' : null} notes={notes as Note[]} voice={!!voice} nextSample={following}
        lines={sentences.map((s) => s.text)} book={page.book_title} author={page.author} />
    </>
  )
}
