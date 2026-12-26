import { after } from 'next/server'
import { currentClips } from '@/lib/book'
import { db } from '@/lib/db'
import { ApiError } from '@/lib/errors'
import { newKey, remove, store } from '@/lib/files'
import { meterFor } from '@/lib/limits'
import { ownPage } from '@/lib/pages'
import { applyReading, saveReading } from '@/lib/reading'
import { recordings } from '@/lib/recordings'
import { route, wavFrom } from '@/lib/route'
import { transcribe } from '@/lib/sarvam'
import { view } from '@/lib/view'

export const maxDuration = 60

/** One stretch of reading, sent after a pause. The client's ID makes a retry return the first answer. */
export const POST = route(async (req, { id }) => {
  const form = await req.formData()
  const clientId = String(form.get('clientId') ?? ''), sequence = Number(form.get('sequence'))
  const only = form.get('sentenceId') ? String(form.get('sentenceId')) : undefined
  if (!/^[0-9a-f-]{36}$/.test(clientId) || !Number.isInteger(sequence) || sequence < 0) throw new ApiError(400, 'segment', 'The recording was sent without its number.')
  const sql = db()
  const [full, { bytes, secs }, [known]] = await Promise.all([
    ownPage(id), wavFrom(form, 29), sql`select id, audio_key, status, result from segments where page_id = ${id} and client_id = ${clientId}`,
  ])
  const { page, sentences, takes, reader } = full
  if (known?.status === 'done') return Response.json({ ...known.result, page: view(full) })
  if (page.status !== 'reading') throw new ApiError(409, 'state', 'This page is not open for reading.')
  const target = only ? sentences.find((s) => s.id === only) : undefined
  if (only && !target) throw new ApiError(404, 'not_found', 'That sentence is not on this page.')

  // Store and listen at the same time. The recording is kept even if recognition fails.
  const key: string = known?.audio_key ?? newKey('segments', 'wav')
  const stored = Promise.all([
    store(key, bytes, 'audio/wav'),
    known ? [known] : sql`insert into segments (page_id, client_id, sequence, audio_key, seconds) values (${id}, ${clientId}, ${sequence}, ${key}, ${secs}) returning id`,
  ])
  const listened = (async () => {
    const heard = await transcribe(bytes, secs, page.language, meterFor(reader))
    return { heard, result: await applyReading(sentences, page.cursor, heard, key, page.language, meterFor(reader), only) }
  })()
  const [kept, done] = await Promise.allSettled([stored, listened])
  if (kept.status === 'rejected') throw kept.reason
  if (done.status === 'rejected') throw done.reason
  const segment = kept.value[1][0].id as string, { heard, result } = done.value

  if (result.offPage && only) {
    await sql`delete from segments where id = ${segment}`
    after(() => remove([key]))
    throw new ApiError(422, 'off_page', 'That did not sound like this sentence. Try reading it once more.')
  }
  await sql`update segments set words = ${JSON.stringify(heard)}::jsonb where id = ${segment}`
  // Before a sentence is read again, keep the earlier version so the two can be compared.
  if (target && !takes.some((t) => t.sentence_id === target.id && t.source === 'read')) {
    const { clips } = currentClips(target, [], await recordings(id))
    if (clips.length) await sql`insert into takes (sentence_id, source, clips) values (${target.id}, 'read', ${JSON.stringify(clips)}::jsonb)`
  }
  const reply = {
    offPage: result.offPage, cursor: result.cursor, heard: heard.map((h) => h.text).join(' '),
    // Only for the ink. Words without a time are filled in on screen, and never stored with an invented one.
    ink: result.readings.flatMap((r) => r.reading.map((w, i) => (w?.key === key && w.s != null && w.e != null ? { sentenceId: r.sentence_id, word: i, s: w.s, e: w.e } : null))).filter(Boolean),
  }
  return Response.json({ ...reply, page: view(await saveReading(id, result, segment, reply, only)) })
})
