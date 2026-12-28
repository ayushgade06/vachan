import { ownPage } from '@/lib/pages'
import { route } from '@/lib/route'
import { talk } from '@/lib/talk'

/** The reader talks about their own page, after telling it back. */
export const POST = route(async (_req, { id }) => {
  const { page, sentences, reader } = await ownPage(id)
  return talk(reader, page.insights?.title || page.book_title, page.language, sentences.map((s) => s.text).join(' '))
})
