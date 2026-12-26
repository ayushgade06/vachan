import { db, type WordReading } from '@/lib/db'
import { ApiError } from '@/lib/errors'
import { save } from '@/lib/files'
import { meterFor } from '@/lib/limits'
import { fullPage, ownPage } from '@/lib/pages'
import { recordings } from '@/lib/recordings'
import { repairedSpeech } from '@/lib/repair'
import { route } from '@/lib/route'
import { displayWords, norm } from '@/lib/text'
import { view } from '@/lib/view'
import { seconds, writeWav } from '@/lib/wav'

export const maxDuration = 120

/**
 * keep       the reading was right as it is
 * page_error the page was wrong: replace the printed word with `text` (empty removes it)
 * repair     speak this sentence in the reader's own cloned voice
 */
export const POST = route(async (req, { id }) => {
  const sql = db()
  const [m] = await sql`select m.*, s.page_id from mismatches m join sentences s on s.id = m.sentence_id where m.id = ${id}`
  if (!m) throw new ApiError(404, 'not_found', 'That mark is already settled.')
  const { page, sentences, takes, reader } = await ownPage(m.page_id)
  if (page.status !== 'reading') throw new ApiError(409, 'state', 'This page is not open for changes.')
  if (m.resolution) return Response.json(view((await fullPage(page.id))!))
  const s = sentences.find((x) => x.id === m.sentence_id)!
  const { action, text } = await req.json().catch(() => ({}))
  const at = m.word_index as number
  const words = displayWords(s.text)
  const reading: (WordReading | null)[] = words.map((_, i) => s.reading[i] ?? null)

  if (action === 'keep') {
    if (reading[at]) reading[at] = { ...reading[at]!, st: 'ok' }
    await sql.transaction([
      sql`update mismatches set resolution = 'keep' where id = ${id}`,
      sql`update sentences set reading = ${JSON.stringify(reading)}::jsonb where id = ${s.id}`,
    ])
  } else if (action === 'page_error') {
    const value = typeof text === 'string' ? text.replace(/\s+/g, ' ').trim() : m.heard_word
    if (value.length > 80) throw new ApiError(400, 'text', 'Correct one word at a time.')
    // Punctuation belongs to the page, so it stays when only the word changes.
    const old = m.verdict === 'extra' ? '' : words[at]
    const head = /^[\p{P}\p{S}]*/u.exec(old)![0], tail = old.slice(head.length).match(/[\p{P}\p{S}\s]*$/u)![0]
    const fresh = value ? displayWords(norm(old) && norm(value) ? head + value.replace(/^[\p{P}\p{S}]+|[\p{P}\p{S}]+$/gu, '') + tail : value) : []
    const cut = m.verdict === 'extra' ? 0 : 1
    if (!fresh.length && tail.trim() && at > 0) words[at - 1] += tail.trim()
    words.splice(at, cut, ...fresh)
    if (!words.length) throw new ApiError(400, 'text', 'A sentence needs at least one word.')
    const read = reading[at]?.key ? { ...reading[at]!, st: 'ok' as const } : reading[at - 1]?.key ? { ...reading[at - 1]!, st: 'ok' as const } : null
    reading.splice(at, cut, ...fresh.map(() => read))
    const shift = fresh.length - cut
    await sql.transaction([
      sql`update mismatches set resolution = 'page_error' where id = ${id}`,
      sql`update mismatches set word_index = word_index + ${shift} where sentence_id = ${s.id} and word_index > ${at} and resolution is null`,
      sql`update sentences set text = ${words.join(' ')}, reading = ${JSON.stringify(reading)}::jsonb where id = ${s.id}`,
      sql`update pages set cursor = greatest(0, cursor + ${shift}) where id = ${page.id}`,
    ])
  } else if (action === 'repair') {
    const [voice] = await sql`select voice_id from voices where reader_id = ${reader} and delete_after > now()`
    if (!voice) throw new ApiError(409, 'consent', 'Give permission to use your voice first.')
    const pcm = await repairedSpeech(voice.voice_id, s.text, page.language, meterFor(reader))
    const key = await save('repairs', writeWav(pcm), 'audio/wav', 'wav')
    const before = takes.some((t) => t.sentence_id === s.id && t.source === 'read') ? [] : (await recordings(page.id))(s)
    await sql.transaction([
      ...(before.length ? [sql`insert into takes (sentence_id, source, clips) values (${s.id}, 'read', ${JSON.stringify(before)}::jsonb)`] : []),
      sql`update takes set selected = false where sentence_id = ${s.id}`,
      sql`insert into takes (sentence_id, source, clips, selected) values (${s.id}, 'repaired', ${JSON.stringify([{ key, start: 0, end: seconds(pcm) }])}::jsonb, true)`,
      sql`update mismatches set resolution = 'repair' where sentence_id = ${s.id} and resolution is null`,
      sql`update sentences set reading = ${JSON.stringify(words.map((_, i) => ({ ...(reading[i] ?? {}), st: 'ok' })))}::jsonb where id = ${s.id}`,
    ])
  } else throw new ApiError(400, 'action', 'Unknown action.')
  return Response.json(view((await fullPage(page.id))!))
})
