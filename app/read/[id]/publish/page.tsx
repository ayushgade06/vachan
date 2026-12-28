import { redirect } from 'next/navigation'
import { Mast } from '@/components/Mast'
import { Publish, type Note } from '@/components/Publish'
import { db } from '@/lib/db'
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
    sql`select id, public_id, repaired_count from publications where page_id = ${id}`,
    sql`select 1 from voices where reader_id = ${page.reader_id} and delete_after > now()`,
  ])
  const notes = book ? await sql`select id, text, translated, language from notes where publication_id = ${book.id} order by created_at desc` : []
  const at = samples.findIndex((s) => s.id === page.sample_id)
  const following = at >= 0 && samples[at + 1]?.title === samples[at].title ? samples[at + 1].id : null
  return (
    <>
      <Mast ui={await uiLanguage()} />
      <Publish id={id} language={page.language} sentences={sentences.length} repaired={book?.repaired_count ?? takes.filter((t) => t.selected && t.source === 'repaired').length}
        recap={!!told} publicId={book?.public_id ?? null} notes={notes as Note[]} voice={!!voice} nextSample={following}
        lines={sentences.map((s) => s.text)} book={page.book_title} author={page.author} />
    </>
  )
}
