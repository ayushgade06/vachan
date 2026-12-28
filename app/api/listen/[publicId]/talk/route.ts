import { ApiError } from '@/lib/errors'
import { publication } from '@/lib/listen'
import { route } from '@/lib/route'
import { talk } from '@/lib/talk'
import { ensureReader } from '@/lib/session'

/** Opens one spoken conversation about a page. The browser then talks to Sarvam directly, for two minutes at most. */
export const POST = route(async (_req, { publicId }) => {
  const p = await publication(publicId)
  if (!p) throw new ApiError(404, 'not_found', 'This page is no longer shared.')
  return talk(await ensureReader(), p.title, p.language, p.timeline.map((s) => s.text).join(' '))
})
