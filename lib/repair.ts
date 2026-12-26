// "Fix in my voice": choose a clean sample, make a voice, speak one sentence of the page, and check it.

import { align, editDistance, type Heard } from './align.ts'
import { db, type Sentence } from './db.ts'
import { ApiError } from './errors.ts'
import { load } from './files.ts'
import type { Lang } from './languages.ts'
import { cloneSpeech, deleteVoice, SarvamError, transcribe, type Meter } from './sarvam.ts'
import { displayWords, norm } from './text.ts'
import { concat, readWav, seconds, silence, slice, writeWav, type Pcm } from './wav.ts'

const WANT = 14

/** The longest stretches without a mark, from the reader's own reading of this page, up to about 14 seconds. */
export async function cleanSample(sentences: Sentence[], heardBy: Record<string, Heard[]>, extra: Pcm): Promise<Pcm> {
  const runs: { key: string; start: number; end: number }[] = []
  let run: (typeof runs)[0] | null = null
  for (const r of sentences.flatMap((s) => s.reading)) {
    const h = r?.key && r.a !== undefined && r.b !== undefined ? heardBy[r.key] : null
    if (!r || r.st !== 'ok' || !h) { run = null; continue }
    const start = h[r.a!]?.start, end = h[r.b!]?.end
    if (start == null || end == null) continue
    if (run && run.key === r.key && end >= run.end) run.end = end
    else runs.push((run = { key: r.key!, start, end }))
  }
  runs.sort((a, b) => b.end - b.start - (a.end - a.start))
  const parts: Pcm[] = []
  let have = 0
  for (const r of runs.slice(0, 4)) {
    if (have >= WANT || r.end - r.start < 1.5) break
    const pcm = slice(readWav(await load(r.key)), Math.max(0, r.start - 0.05), Math.min(r.end + 0.1, r.start + (WANT - have)))
    if (parts.length && pcm.rate !== parts[0].rate) continue
    if (parts.length) parts.push(silence(0.2, pcm.rate))
    parts.push(pcm)
    have += seconds(pcm)
  }
  if (have < 9 && (!parts.length || parts[0].rate === extra.rate)) parts.push(extra)
  return concat(parts, parts[0].rate)
}

/** True when the words heard back are the words on the page. */
export function saysTheSentence(text: string, heard: Heard[], lang: Lang): boolean {
  const words = displayWords(text)
  const a = align(words, heard, 0, lang, { only: [0, words.length] })
  if (a.offPage || a.extras.length > 1) return false
  return a.matches.every((m) => m.state === 'ok' ||
    (m.state === 'differs' && editDistance(norm(words[m.page], lang), norm(heard.slice(m.from, m.to + 1).map((h) => h.text).join(''), lang)) <= 0.34))
}

export async function repairedSpeech(voiceId: string, text: string, lang: Lang, meter: Meter): Promise<Pcm> {
  if (text.length > 900) throw new ApiError(422, 'too_long', 'This sentence is too long to fix this way. Read it again instead.')
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const pcm = readWav(await cloneSpeech(voiceId, text, lang, meter))
      const heard = await transcribe(writeWav(pcm), seconds(pcm), lang, meter)
      if (saysTheSentence(text, heard, lang)) return pcm
    } catch (e) {
      if (!(e instanceof SarvamError) || attempt) throw e
    }
  }
  throw new ApiError(422, 'repair_failed', 'The repaired sentence did not pass its check, so it was not used. Read it again instead.')
}

export async function forgetVoice(reader: string): Promise<boolean> {
  const sql = db()
  const rows = await sql`select voice_id from voices where reader_id = ${reader}`
  if (!rows[0]) return false
  await deleteVoice(rows[0].voice_id).catch((e) => { if (!(e instanceof SarvamError) || e.status !== 404) throw e })
  await sql`delete from voices where reader_id = ${reader}`
  return true
}
