import { after } from 'next/server'
import { currentClips } from '@/lib/book'
import { db } from '@/lib/db'
import { ApiError } from '@/lib/errors'
import { keepRecording, newKey } from '@/lib/files'
import { meterFor, spare } from '@/lib/limits'
import { findWords } from '@/lib/notes'
import { ownPage } from '@/lib/pages'
import { applyReading, saveReading } from '@/lib/reading'
import { recordings } from '@/lib/recordings'
import { route, wavFrom } from '@/lib/route'
import { transcribe } from '@/lib/sarvam'
import { view } from '@/lib/view'

export const maxDuration = 120 // the reply takes about a second; the hard words are looked up after it

/** One stretch of reading, sent after a pause. The client's ID makes a retry return the first answer. */
export const POST = route(async (req, { id }) => {
  const t0 = performance.now(), took: string[] = []
  const mark = (name: string, from = t0) => { took.push(`${name};dur=${Math.round(performance.now() - from)}`) }
  const form = await req.formData()
  mark('body')
  const clientId = String(form.get('clientId') ?? ''), sequence = Number(form.get('sequence'))
  const only = form.get('sentenceId') ? String(form.get('sentenceId')) : undefined
  if (!/^[0-9a-f-]{36}$/.test(clientId) || !Number.isInteger(sequence) || sequence < 0) throw new ApiError(400, 'segment', 'The recording was sent without its number.')
  const sql = db()
  const [full, { bytes, secs }, [known]] = await Promise.all([
    ownPage(id), wavFrom(form, 29), sql`select id, audio_key, status, result from segments where page_id = ${id} and client_id = ${clientId}`,
  ])
  mark('page')
  const { page, sentences, takes, reader } = full
  if (known?.status === 'done') return Response.json({ ...known.result, page: view(full) })
  if (page.status !== 'reading') throw new ApiError(409, 'state', 'This page is not open for reading.')
  const target = only ? sentences.find((s) => s.id === only) : undefined
  if (only && !target) throw new ApiError(404, 'not_found', 'That sentence is not on this page.')

  if (target?.given || (!only && sentences.some((s) => s.given))) throw new ApiError(409, 'state', 'A computer voice reads this line.')

  // Store and listen at the same time. The recording is kept even if recognition fails.
  const key: string = known?.audio_key ?? newKey('segments', 'wav')
  // Promise.resolve matters: a Neon query runs again for every `then`, and this one is awaited in three places.
  const stored = known ? Promise.resolve([known]) : Promise.resolve(sql`insert into segments (page_id, client_id, sequence, audio_key, seconds, audio)
    values (${id}, ${clientId}, ${sequence}, ${key}, ${secs}, decode(${Buffer.from(bytes).toString('base64')}, 'base64')) returning id`)
  if (!known) after(() => stored.then(() => keepRecording(key, bytes)).catch((e) => console.error('Recording not moved yet:', (e as Error).name)))
  const listened = (async () => {
    const heard = await transcribe(bytes, secs, page.language, meterFor(reader))
    mark('heard')
    const result = await applyReading(sentences, page.cursor, heard, key, page.language, meterFor(reader), only)
    mark('judged')
    return { heard, result }
  })()
  void stored.then(() => mark('stored'), () => {})
  const [kept, done] = await Promise.allSettled([stored, listened])
  if (kept.status === 'rejected') throw kept.reason
  if (done.status === 'rejected') throw done.reason
  if (!page.words_at && !done.value.result.offPage) after(async () => {
    if (await spare(reader)) await findWords(page, sentences, meterFor(reader))
  })
  const segment = kept.value[0].id as string, { heard, result } = done.value

  if (result.offPage && only) {
    await sql`delete from segments where id = ${segment}`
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
  const saved = await saveReading(id, result, segment, reply, only)
  // A word that went wrong before and is right now comes back with the page on a later day.
  const now = result.readings.find((r) => r.sentence_id === only)?.reading
  const fixed = full.mismatches.filter((m) => m.sentence_id === only && !m.resolution && (m.verdict === 'misread' || m.verdict === 'skipped') && now?.[m.word_index]?.st === 'ok')
  if (fixed.length) await sql`insert into slips (sentence_id, word_index, word) select ${only}, x.at, x.word from jsonb_to_recordset(${JSON.stringify(fixed.map((m) => ({ at: m.word_index, word: m.page_word })))}::jsonb) as x(at int, word text) on conflict do nothing`
  mark('saved')
  return Response.json({ ...reply, page: view(saved) }, { headers: { 'Server-Timing': took.join(', ') } }) // milliseconds since the request arrived
})
