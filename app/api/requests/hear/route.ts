import { ApiError } from '@/lib/errors'
import { isLang } from '@/lib/languages'
import { meterFor, spare } from '@/lib/limits'
import { understand } from '@/lib/requests'
import { route, wavFrom } from '@/lib/route'
import { transcribe } from '@/lib/sarvam'
import { ensureReader } from '@/lib/session'
import { norm } from '@/lib/text'

export const maxDuration = 60

/** A wish said out loud, as form fields to check. Nothing is saved here, and the recording is not kept. */
export const POST = route(async (req) => {
  const reader = await ensureReader(), form = await req.formData(), lang = form.get('language')
  if (!isLang(lang)) throw new ApiError(400, 'language', 'Choose the language you will speak.')
  const { bytes, secs } = await wavFrom(form, 21)
  if (!(await spare(reader))) throw new ApiError(429, 'spare', 'Speaking is not available any more today. You can type instead.')
  const meter = meterFor(reader)
  const said = (await transcribe(bytes, secs, lang, meter, 'transcribe')).map((h) => h.text).join(' ')
  if (!norm(said)) throw new ApiError(422, 'silent', 'Nothing was heard. Check your microphone and try again.')
  return Response.json({ said, ...(await understand(said, lang, meter)) })
})
