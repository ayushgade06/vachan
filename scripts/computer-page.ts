// One sample page read by a computer voice and labelled so. It runs the same code as a real reading.
import samples from '../lib/samples.json' with { type: 'json' }
import { db } from '../lib/db.ts'
import { save } from '../lib/files.ts'
import { fullPage } from '../lib/pages.ts'
import { publishPage } from '../lib/publish.ts'
import { applyReading, saveReading } from '../lib/reading.ts'
import type { Lang } from '../lib/languages.ts'
import { speak, transcribe, type Meter } from '../lib/sarvam.ts'
import { splitSentences } from '../lib/text.ts'
import { readWav, seconds } from '../lib/wav.ts'

export const free: Meter = (_s, _p, call) => call()
export async function computerPage(owner: string, sampleId: string, opts: { title: string; publicId: string; previous?: string | null; speaker?: string }) {
  const sql = db(), s = samples.find((x) => x.id === sampleId)!, LANG = s.lang as Lang
  const [page]: Record<string, any>[] = await sql`insert into pages (reader_id, previous_id, sample_id, book_title, author, language, source_url, rights_basis, status)
    values (${owner}, ${opts.previous ?? null}, ${sampleId}, ${s.title}, ${s.author}, ${LANG}, ${s.sourceUrl}, 'public-domain', 'reading') returning id`
  const list = splitSentences(s.text)
  for (const [position, text] of list.entries()) await sql`insert into sentences (page_id, position, paragraph, text, original_text) values (${page.id}, ${position}, 0, ${text}, ${text})`
  const spoken = await Promise.all(list.map(async (text) => {
    const wav = await speak(text, LANG, free, { speaker: opts.speaker })
    const [heard, key] = await Promise.all([transcribe(wav, seconds(readWav(wav)), LANG), save('segments', wav, 'audio/wav', 'wav')])
    return { heard, key, secs: seconds(readWav(wav)) }
  }))
  let full = (await fullPage(page.id))!
  for (const [i, x] of spoken.entries()) {
    const [seg] = await sql`insert into segments (page_id, client_id, sequence, audio_key, seconds, words) values (${page.id}, ${crypto.randomUUID()}, ${i}, ${x.key}, ${x.secs}, ${JSON.stringify(x.heard)}::jsonb) returning id`
    const r = await applyReading(full.sentences, full.page.cursor, x.heard, x.key, LANG, free, full.sentences[i].id)
    full = await saveReading(page.id, { ...r, cursor: 0 }, seg.id, {})
  }
  // The text was spoken exactly as printed, so what is left are spellings that recognition writes differently.
  for (const m of full.mismatches) console.log(`  ${m.verdict}: page "${m.page_word}" heard "${m.heard_word}"`)
  await sql`update mismatches set resolution = 'keep' where sentence_id = any(${full.sentences.map((x) => x.id)}::uuid[])`
  for (const x of full.sentences) await sql`update sentences set reading = ${JSON.stringify(x.reading.map((w) => w && { ...w, st: 'ok' }))}::jsonb where id = ${x.id}`
  full = (await fullPage(page.id))!
  await publishPage(full, { title: opts.title, reader: '', synthetic: true, publicId: opts.publicId }, free)
  return full
}
