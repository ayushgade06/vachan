import { redirect } from 'next/navigation'
import { Check } from '@/components/Check'
import { Desk } from '@/components/Desk'
import { Mast } from '@/components/Mast'
import { Scene } from '@/components/Scene'
import { db } from '@/lib/db'
import parts from '@/lib/parts.json'
import { readerPage } from '@/lib/reader-page'
import { uiLanguage } from '@/lib/ui'
import { view } from '@/lib/view'

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const full = await readerPage(id)
  if (full.page.status === 'published') redirect(`/read/${id}/publish`)
  // Page two opens by asking for page one from memory, unless that has been done.
  const previous = full.page.previous_id
  const [told] = previous ? await db()`select page_id from recaps where page_id = ${previous}` : []
  const initial = view(full)
  const part = parts.find((p) => p.id === full.page.sample_id)
  return (
    <>
      <Mast ui={await uiLanguage()} />
      {part && initial.sentences.some((s) => !s.given && s.states.some((x) => !x)) ? <Scene initial={initial} names={part.names} me={part.you} /> : full.page.status === 'reading' ? <Desk initial={initial} askAbout={previous && !told ? previous : null} /> : <Check initial={initial} />}
    </>
  )
}
