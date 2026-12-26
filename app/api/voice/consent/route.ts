import { consentHeard, openChallenge } from '@/lib/consent'
import { db } from '@/lib/db'
import { ApiError } from '@/lib/errors'
import { meterFor } from '@/lib/limits'
import { ownPage } from '@/lib/pages'
import { heardByKey } from '@/lib/recordings'
import { cleanSample, forgetVoice } from '@/lib/repair'
import { route, wavFrom } from '@/lib/route'
import { createVoice, SarvamError, transcribe } from '@/lib/sarvam'
import { writeWav } from '@/lib/wav'

export const maxDuration = 120

export const POST = route(async (req) => {
  const form = await req.formData()
  const pageId = String(form.get('pageId') ?? '')
  if (!/^[0-9a-f-]{36}$/.test(pageId)) throw new ApiError(400, 'page', 'Open a page first.')
  const { page, sentences, reader } = await ownPage(pageId)
  if (form.get('agreed') !== 'yes') throw new ApiError(400, 'consent', 'Tick the box to give permission.')
  const challenge = openChallenge(String(form.get('token') ?? ''), reader)
  if (!challenge) throw new ApiError(400, 'expired', 'These words have expired. Close this and open it again for new ones.')
  const { bytes, pcm, secs } = await wavFrom(form, 29)
  const heard = await transcribe(bytes, secs, challenge.lang, meterFor(reader))
  if (!consentHeard(heard, challenge.lang, challenge.words)) throw new ApiError(422, 'words', 'The three words were not heard clearly. Read the whole sentence again.')

  const sample = await cleanSample(sentences, await heardByKey(pageId), pcm)
  await forgetVoice(reader)
  let voice: string
  try {
    voice = await createVoice(writeWav(sample), `vachan-${crypto.randomUUID().slice(0, 8)}`, page.language, meterFor(reader))
  } catch (e) {
    if (e instanceof SarvamError && e.status === 422) throw new ApiError(422, 'quality', 'The recording is not clear enough to copy your voice. Read the sentence again yourself instead.')
    if (e instanceof SarvamError && e.status === 403) throw new ApiError(503, 'voices_full', 'No more voices can be made right now. Read the sentence again yourself instead.')
    throw e
  }
  const [row] = await db()`insert into voices (reader_id, voice_id) values (${reader}, ${voice})
    on conflict (reader_id) do update set voice_id = excluded.voice_id, consent_at = now(), delete_after = now() + interval '24 hours' returning delete_after`
  return Response.json({ ok: true, expiresAt: row.delete_after })
})
