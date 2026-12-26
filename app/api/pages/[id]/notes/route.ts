import { WORDS_SECONDS } from '@/lib/notes'
import { ownPage } from '@/lib/pages'
import { route } from '@/lib/route'

/** What AI wrote about this page, for the reader to correct. `looking`: hard words may still arrive. */
export const GET = route(async (_req, { id }) => {
  const { page } = await ownPage(id)
  const looking = !page.words && !!page.words_at && Date.now() - new Date(page.words_at).getTime() < (WORDS_SECONDS + 15) * 1000
  return Response.json({ picture: page.picture, words: page.words ?? [], looking })
})
