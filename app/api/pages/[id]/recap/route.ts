import { db } from '@/lib/db'
import { encodeMp3 } from '@/lib/book'
import { ApiError } from '@/lib/errors'
import { load, remove, save, send } from '@/lib/files'
import { insightsFor } from '@/lib/insights'
import { meterFor } from '@/lib/limits'
import { ownPage } from '@/lib/pages'
import { route, wavFrom } from '@/lib/route'
import { covered, dictate, SarvamError, transcribe } from '@/lib/sarvam'
import { norm } from '@/lib/text'
import { resample, seconds, splitQuiet, writeWav } from '@/lib/wav'

export const maxDuration = 120

/** The page told back from memory. Dictate writes it down, 105B knows the points, Prism checks which were covered. */
export const POST = route(async (req, { id }) => {
  const { page, sentences, reader } = await ownPage(id)
  if (page.status !== 'reading' && page.status !== 'published') throw new ApiError(409, 'state', 'Read the page first.')
  const { pcm } = await wavFrom(await req.formData(), 65)
  const meter = meterFor(reader)
  const parts = splitQuiet(resample(pcm, 16000))
  const write = async (p: (typeof parts)[0]) => {
    const wav = writeWav(p)
    try {
      return await dictate(wav, seconds(p), page.language, meter)
    } catch (e) {
      if (!(e instanceof SarvamError)) throw e // a reached limit stops here
      return (await transcribe(wav, seconds(p), page.language, meter, 'transcribe')).map((h) => h.text).join(' ')
    }
  }
  const [texts, insights] = await Promise.all([Promise.all(parts.map(write)), insightsFor(page, sentences, meter)])
  const text = texts.join(' ').replace(/\s+/g, ' ').trim()
  if (!norm(text)) throw new ApiError(422, 'silent', 'Nothing was heard. Check your microphone and tell it again.')
  const scores = insights.points.length ? await covered(text, insights.points.map((p) => p.point), meter) : []
  const points = insights.points.map((p, i) => ({ ...p, covered: scores[i] >= 0.5 }))

  const sql = db()
  const [old] = await sql`select audio_key from recaps where page_id = ${id}`
  const key = await save('recaps', await encodeMp3(resample(pcm, 24000)), 'audio/mpeg', 'mp3')
  await sql`insert into recaps (page_id, audio_key, text, points) values (${id}, ${key}, ${text}, ${JSON.stringify(points)}::jsonb)
    on conflict (page_id) do update set audio_key = excluded.audio_key, text = excluded.text, points = excluded.points, created_at = now()`
  if (old) await remove([old.audio_key])
  return Response.json({ text, points })
})

export const GET = route(async (req, { id }) => {
  await ownPage(id)
  const [r] = await db()`select * from recaps where page_id = ${id}`
  if (!r) throw new ApiError(404, 'not_found', 'There is no recap yet.')
  if (new URL(req.url).searchParams.has('audio')) return send(req, await load(r.audio_key), 'audio/mpeg', { 'Cache-Control': 'private, no-store' })
  return Response.json({ text: r.text, points: r.points })
})

export const DELETE = route(async (_req, { id }) => {
  await ownPage(id)
  const [r] = await db()`delete from recaps where page_id = ${id} returning audio_key`
  if (r) await remove([r.audio_key])
  return new Response(null, { status: 204 })
})
