import { ApiError } from '@/lib/errors'
import { LANGUAGES } from '@/lib/languages'
import { meterFor, spare } from '@/lib/limits'
import { publication } from '@/lib/listen'
import { route } from '@/lib/route'
import { canTalk, openCall } from '@/lib/sarvam'
import { ensureReader } from '@/lib/session'

/** Opens one spoken conversation about a page. The browser then talks to Sarvam directly, for two minutes at most. */
export const POST = route(async (_req, { publicId }) => {
  const p = await publication(publicId)
  if (!p || !canTalk()) throw new ApiError(404, 'not_found', 'This page is no longer shared.')
  const listener = await ensureReader()
  if (!(await spare(listener))) throw new ApiError(429, 'limit', "Today's limit is reached. It opens again within a day.")
  const url = await openCall(meterFor(listener))
  const language = LANGUAGES[p.language].english
  return Response.json({ url, start: { initial_language_name: language, agent_variables: { page_title: p.title, page_language: language, page_text: p.timeline.map((s) => s.text).join(' ') } } })
})
