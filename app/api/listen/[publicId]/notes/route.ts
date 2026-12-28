import { db } from '@/lib/db'
import { encodeMp3 } from '@/lib/book'
import { ApiError } from '@/lib/errors'
import { save } from '@/lib/files'
import { isLang } from '@/lib/languages'
import { meterFor } from '@/lib/limits'
import { publication } from '@/lib/listen'
import { route, wavFrom } from '@/lib/route'
import { transcribe, translate } from '@/lib/sarvam'
import { ensureReader } from '@/lib/session'
import { norm } from '@/lib/text'
import { resample } from '@/lib/wav'

export const maxDuration = 60

/** A listener's spoken reply. It is private to the reader, who sees it in the language of the book. */
export const POST = route(async (req, { publicId }) => {
  const p = await publication(publicId)
  if (!p) throw new ApiError(404, 'not_found', 'This page is no longer shared.')
  if (p.synthetic) throw new ApiError(409, 'state', 'A computer voice read this sample, so nobody would hear the note.')
  const listener = await ensureReader()
  const form = await req.formData()
  const lang = form.get('language')
  if (!isLang(lang)) throw new ApiError(400, 'language', 'Choose the language you will speak.')
  const { bytes, pcm, secs } = await wavFrom(form, 29)
  const sql = db()
  const [{ n }] = await sql`select count(*)::int as n from notes where publication_id = ${p.id} and created_at > now() - interval '1 day'`
  if (n >= 20) throw new ApiError(429, 'limit', 'This page has received many notes today. Try again tomorrow.')
  const meter = meterFor(listener)
  const text = (await transcribe(bytes, secs, lang, meter, 'transcribe')).map((h) => h.text).join(' ')
  if (!norm(text)) throw new ApiError(422, 'silent', 'Nothing was heard. Check your microphone and try again.')
  const translated = lang === p.language ? null : await translate(text.slice(0, 1000), lang, p.language, meter).catch(() => null)
  const key = await save('notes', await encodeMp3(resample(pcm, 24000)), 'audio/mpeg', 'mp3')
  await sql`insert into notes (publication_id, audio_key, text, translated, language, reader_id) values (${p.id}, ${key}, ${text}, ${translated}, ${lang}, ${listener})`
  return Response.json({ ok: true, text }, { status: 201 })
})
