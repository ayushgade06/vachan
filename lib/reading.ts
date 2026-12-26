// Turns one recording into marks on the page: Saaras hears, the aligner compares, Prism weighs what is left.

import { align, type Heard } from './align.ts'
import { db, type Clip, type Mismatch, type Sentence, type WordReading } from './db.ts'
import type { Lang } from './languages.ts'
import { judge, type Meter } from './sarvam.ts'
import { pageQueries, toPage, type FullPage } from './pages.ts'
import { displayWords, norm } from './text.ts'
import { decide } from './verdict.ts'

type Flat = { words: string[]; at: { s: number; w: number }[]; starts: number[] }
export function flatten(sentences: Pick<Sentence, 'text'>[]): Flat {
  const words: string[] = [], at: Flat['at'] = [], starts: number[] = []
  sentences.forEach((sentence, s) => {
    starts.push(words.length)
    displayWords(sentence.text).forEach((word, w) => { words.push(word); at.push({ s, w }) })
  })
  return { words, at, starts }
}

export type NewMismatch = Omit<Mismatch, 'id' | 'resolution'>
export type ReadResult = {
  cursor: number; offPage: boolean
  readings: { sentence_id: string; reading: (WordReading | null)[] }[] // changed sentences only
  mismatches: NewMismatch[]
  touched: { sentence_id: string; word_index: number }[]
}

export async function applyReading(
  sentences: Sentence[], cursor: number, heard: Heard[], key: string, lang: Lang, meter: Meter, onlySentence?: string,
): Promise<ReadResult> {
  const { words, at, starts } = flatten(sentences)
  const only = onlySentence === undefined ? -1 : sentences.findIndex((s) => s.id === onlySentence)
  const current = at[Math.max(0, Math.min(cursor, words.length) - 1)]?.s ?? 0
  const a = align(words, heard, cursor, lang, only >= 0
    ? { only: [starts[only], starts[only + 1] ?? words.length] }
    : { sentenceStart: starts[current] })
  const result: ReadResult = { cursor: only >= 0 ? cursor : a.cursor, offPage: a.offPage, readings: [], mismatches: [], touched: [] }
  if (a.offPage) return result

  const readings = new Map<number, (WordReading | null)[]>()
  const readingOf = (s: number) => {
    if (!readings.has(s)) {
      const n = (starts[s + 1] ?? words.length) - starts[s]
      readings.set(s, s === only ? Array(n).fill(null) : Array.from({ length: n }, (_, i) => sentences[s].reading[i] ?? null))
    }
    return readings.get(s)!
  }
  const disputes: { id: string; s: number; w: number; page: string; heard: string }[] = []
  const say = (from: number, to: number) => heard.slice(from, to + 1).map((h) => h.text).join(' ').replace(/[।.,?!"'“”]+$/u, '')

  for (const m of a.matches) {
    const { s, w } = at[m.page]
    result.touched.push({ sentence_id: sentences[s].id, word_index: w })
    if (m.state === 'skipped') {
      // Going back over a passage must not erase a word that was already read.
      if (readingOf(s)[w]?.st === 'ok') continue
      readingOf(s)[w] = { st: 'skipped' }
      result.mismatches.push({ sentence_id: sentences[s].id, word_index: w, page_word: words[m.page], heard_word: '', verdict: 'skipped', probability: null })
      continue
    }
    readingOf(s)[w] = { st: 'ok', key, a: m.from, b: m.to, s: heard[m.from].start, e: heard[m.to].end }
    if (m.state === 'differs') disputes.push({ id: `w${m.page}`, s, w, page: words[m.page], heard: say(m.from, m.to) })
  }
  // An extra word matters only inside a sentence. Between sentences it is simply not in the book.
  for (const e of a.extras) {
    const spot = at[e.before]
    if (!spot || spot.w === 0 || !norm(heard[e.heard].text)) continue
    result.mismatches.push({ sentence_id: sentences[spot.s].id, word_index: spot.w, page_word: '', heard_word: say(e.heard, e.heard), verdict: 'extra', probability: null })
  }

  await Promise.all([...new Set(disputes.map((d) => d.s))].map(async (s) => {
    const list = disputes.filter((d) => d.s === s)
    // If Prism cannot answer, the reader decides. The mark is kept, with neutral wording.
    const verdicts = await judge(sentences[s].text, list, lang, meter).catch(() => list.map((d) => ({ id: d.id, verdict: 'misread' as const, probability: 0 })))
    list.forEach((d, i) => {
      const mark = decide(verdicts[i].verdict, verdicts[i].probability)
      readingOf(s)[d.w]!.st = mark
      if (mark !== 'ok') result.mismatches.push({ sentence_id: sentences[s].id, word_index: d.w, page_word: d.page, heard_word: d.heard, verdict: mark, probability: verdicts[i].probability })
    })
  }))
  result.readings = [...readings].map(([s, reading]) => ({ sentence_id: sentences[s].id, reading }))
  return result
}

/** Writes a result in one transaction, so a page never shows half a segment, and reads the page back in the same trip. */
export async function saveReading(pageId: string, r: ReadResult, segmentId: string, reply: unknown, reread?: string): Promise<FullPage> {
  const sql = db()
  const rows = await sql.transaction([
    sql`delete from mismatches m using jsonb_to_recordset(${JSON.stringify(r.touched)}::jsonb) as t(sentence_id uuid, word_index int)
        where m.sentence_id = t.sentence_id and m.word_index = t.word_index and m.resolution is null`,
    sql`update sentences s set reading = x.reading from jsonb_to_recordset(${JSON.stringify(r.readings)}::jsonb) as x(sentence_id uuid, reading jsonb) where s.id = x.sentence_id`,
    sql`insert into mismatches (sentence_id, word_index, page_word, heard_word, verdict, probability)
        select sentence_id, word_index, page_word, heard_word, verdict, probability
        from jsonb_to_recordset(${JSON.stringify(r.mismatches)}::jsonb) as x(sentence_id uuid, word_index int, page_word text, heard_word text, verdict text, probability real)`,
    sql`update pages set cursor = ${r.cursor} where id = ${pageId}`,
    sql`update segments set status = 'done', result = ${JSON.stringify(reply)}::jsonb where id = ${segmentId}`,
    sql`update takes set selected = false where sentence_id = ${reread ?? null}`,
    ...pageQueries(sql, pageId),
  ])
  return toPage(rows.slice(-4))!
}

const PAD = 0.12

/**
 * The pieces of recording that make up a sentence, in reading order. Words read in one breath stay
 * in one clip. A clip is widened by 120 ms, but never into a neighbouring word.
 */
export function clipsOf(reading: (WordReading | null)[], heardBy: Record<string, Heard[]>): Clip[] {
  const clips: (Clip & { a: number; b: number })[] = []
  for (const r of reading) {
    if (!r?.key || r.a === undefined || r.b === undefined) continue
    const last = clips.at(-1)
    // Heard words are used once: a compound printed as two words shares one stretch of sound.
    if (last && last.key === r.key && r.a <= last.b + 8 && r.b >= last.b) last.b = r.b
    else if (!(last && last.key === r.key && r.a >= last.a && r.b <= last.b)) clips.push({ key: r.key, a: r.a, b: r.b, start: 0, end: 0 })
  }
  return clips.map(({ key, a, b }) => {
    const h = heardBy[key] ?? []
    const time = (i: number, side: 'start' | 'end', step: 1 | -1) => {
      for (let k = i; h[k]; k += step) if (h[k][side] !== null) return h[k][side]!
      return null
    }
    const start = time(a, 'start', 1) ?? 0
    const end = time(b, 'end', -1) ?? start
    const before = a > 0 ? time(a - 1, 'end', -1) : null
    const after = h[b + 1] ? time(b + 1, 'start', 1) : null
    return {
      key,
      start: Math.max(0, start - PAD, before === null ? 0 : Math.min((before + start) / 2, start)),
      end: Math.min(end + PAD, after === null ? Infinity : Math.max((after + end) / 2, end)),
    }
  })
}
