import { ApiError } from '@/lib/errors'
import { isLang } from '@/lib/languages'
import { meterFor, spare } from '@/lib/limits'
import { publication } from '@/lib/listen'
import { route } from '@/lib/route'
import { translate } from '@/lib/sarvam'
import { ensureReader } from '@/lib/session'
import { portions } from '@/lib/text'

export const maxDuration = 60
const LONGEST = 3000 // characters, about ₹6
// ponytail: kept only while this server runs, so a deleted page leaves nothing behind. A table if it is asked for often.
const kept = new Map<string, string[]>()

/** The page in another language, for a listener who does not know the book's own. */
export const POST = route(async (req, { publicId }) => {
  const p = await publication(publicId)
  if (!p) throw new ApiError(404, 'not_found', 'This page is no longer shared.')
  const to = ((await req.json().catch(() => null)) as { language?: unknown } | null)?.language
  if (!(isLang(to) || to === 'en-IN') || to === p.language) throw new ApiError(400, 'language', 'Choose another language.')
  const name = `${p.id} ${to}`
  let text = kept.get(name)
  if (!text) {
    const parts = portions(p.timeline.map((s) => s.text), 900)
    if (parts.join('').length > LONGEST) throw new ApiError(413, 'too_large', 'This page is too long to translate.')
    const listener = await ensureReader()
    if (!(await spare(listener))) throw new ApiError(429, 'limit', "Today's limit is reached. It opens again within a day.")
    const meter = meterFor(listener)
    text = await Promise.all(parts.map((x) => translate(x, p.language, to, meter, 'formal')))
    if (kept.size >= 200) kept.delete(kept.keys().next().value!)
    kept.set(name, text)
  }
  return Response.json({ text })
})
