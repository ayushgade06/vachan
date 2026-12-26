import { ApiError } from '@/lib/errors'
import { load, send } from '@/lib/files'
import { publication } from '@/lib/listen'
import { route } from '@/lib/route'

/** The book, or one of its spoken parts: ?part=title | repairs | previously | picture | recap */
export const GET = route(async (req, { publicId }) => {
  const p = await publication(publicId)
  const part = new URL(req.url).searchParams.get('part')
  const key = !p ? null : part === null ? p.audio_key : part === 'recap' ? p.recap_key : part === 'title' || part === 'repairs' || part === 'previously' || part === 'picture' ? p.spoken[part] : null
  if (!key) throw new ApiError(404, 'not_found', 'This recording is no longer shared.')
  return send(req, await load(key), 'audio/mpeg')
})
