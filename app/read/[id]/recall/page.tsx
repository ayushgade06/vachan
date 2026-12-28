import { redirect } from 'next/navigation'
import { Mast } from '@/components/Mast'
import { Recall } from '@/components/Recall'
import { db } from '@/lib/db'
import { readerPage } from '@/lib/reader-page'
import { uiLanguage } from '@/lib/ui'

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ next?: string }> }) {
  const [{ id }, { next }] = await Promise.all([params, searchParams])
  const { page } = await readerPage(id)
  if (page.status !== 'reading' && page.status !== 'published') redirect(`/read/${id}`)
  const [told] = await db()`select text, points from recaps where page_id = ${id}`
  return (
    <>
      <Mast ui={await uiLanguage()} />
      <Recall id={id} language={page.language} initial={(told as never) ?? null} read={page.created_at} name={page.book_title} {...(next && /^[0-9a-f-]{36}$/.test(next) ? { next: `/read/${next}`, then: 'desk.start' } : page.status === 'published' ? { next: '/', then: 'app.home' } : { next: `/read/${id}/publish`, then: 'recall.next' })} />
    </>
  )
}
