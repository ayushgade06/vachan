import { ApiError } from '@/lib/errors'
import { publication } from '@/lib/listen'
import { route } from '@/lib/route'

export const GET = route(async (_req, { publicId }) => {
  const p = await publication(publicId)
  if (!p) throw new ApiError(404, 'not_found', 'This page is no longer shared.')
  return Response.json({
    title: p.title, book: p.book_title, author: p.author, reader: p.reader_name, synthetic: p.synthetic, language: p.language,
    seconds: p.seconds, repairedCount: p.repaired_count, timeline: p.timeline, previously: p.recap_text, picture: p.picture, words: p.words,
    audio: `/api/listen/${publicId}/audio`, epub: `/api/listen/${publicId}/epub`,
  })
})
