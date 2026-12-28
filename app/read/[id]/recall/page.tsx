import { redirect } from 'next/navigation'
import { Mast } from '@/components/Mast'
import type { Slip } from '@/components/Practice'
import { Recall } from '@/components/Recall'
import { db } from '@/lib/db'
import { due } from '@/lib/due'
import { gaps } from '@/lib/gaps'
import { readerPage } from '@/lib/reader-page'
import { canTalk } from '@/lib/sarvam'
import { displayWords } from '@/lib/text'
import { uiLanguage } from '@/lib/ui'

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ next?: string }> }) {
  const [{ id }, { next }] = await Promise.all([params, searchParams])
  const { page, sentences } = await readerPage(id)
  if (page.status !== 'reading' && page.status !== 'published') redirect(`/read/${id}`)
  const sql = db()
  const [ui, [told], tellings, slips] = await Promise.all([uiLanguage(), sql`select text, points, created_at from recaps where page_id = ${id}`,
    sql`select points from tellings where page_id = ${id} order by created_at`,
    // Only on a later day. On the day itself the reader has just said them.
    sql`select x.id, x.sentence_id as "sentenceId", x.word_index as at, x.word, s.text from slips x join sentences s on s.id = x.sentence_id
      where s.page_id = ${id} and x.settled_at is null and x.created_at < now() - interval '12 hours' order by s.position, x.word_index limit 5`])
  const points = (told?.points ?? []) as { quote: string; covered: boolean }[]
  const again = !!told && due(new Date(page.created_at), new Date(told.created_at), points.length ? points.filter((p) => p.covered).length / points.length : 1)
  const missed = again && points.some((p) => p.covered) ? points.filter((p) => !p.covered).map((p) => p.quote) : []
  return (
    <>
      <Mast ui={ui} />
      <Recall id={id} language={page.language} initial={told && !again ? { text: told.text, points: told.points } : null} missed={missed} read={page.created_at} ui={ui} talk={canTalk()} why={page.insights?.why ?? null}
        gaps={gaps(sentences.map((s) => s.text), page.language, tellings.length)} slips={slips.filter((x) => displayWords(x.text)[x.at] === x.word) as Slip[]}
        history={tellings.map(({ points: p }) => `${(p as boolean[]).filter(Boolean).length}/${p.length}`)} name={page.book_title} {...(next && /^[0-9a-f-]{36}$/.test(next) ? { next: `/read/${next}`, then: 'desk.start' } : page.status === 'published' ? { next: '/', then: 'app.home' } : { next: `/read/${id}/publish`, then: 'recall.next' })} />
    </>
  )
}
