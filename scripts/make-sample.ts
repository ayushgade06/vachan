// Makes the finished sample: two linked Hindi pages with a recap between them, read by a computer
// voice and labelled so everywhere. It runs the same code as a real reading. Safe to run again.
//   node --env-file=.env --env-file-if-exists=.env.local scripts/make-sample.ts
import samples from '../lib/samples.json' with { type: 'json' }
import { encodeMp3 } from '../lib/book.ts'
import { db } from '../lib/db.ts'
import { remove, save } from '../lib/files.ts'
import { fullPage } from '../lib/pages.ts'
import { publishPage } from '../lib/publish.ts'
import { applyReading, saveReading } from '../lib/reading.ts'
import { SAMPLE_BOOK } from '../lib/sample-book.ts'
import { covered, speak, transcribe, type Meter } from '../lib/sarvam.ts'
import { insightsFor } from '../lib/insights.ts'
import { splitSentences } from '../lib/text.ts'
import { readWav, seconds } from '../lib/wav.ts'

process.env.QUIET = '1'
const OWNER = '00000000-0000-4000-8000-000000000001' // no browser can hold this id, so nobody can edit the sample
const LANG = 'hi-IN', free: Meter = (_s, _p, call) => call()
const TITLES = ['ईद की सुबह', 'ईदगाह जाने की तैयारी']
const RECAP = 'रमजान के तीस रोजों के बाद ईद आई है। गाँव में बड़ी चहल-पहल है और सब ईदगाह जाने की तैयारी कर रहे हैं।'
const sql = db()

const old = await sql`select p.id, b.audio_key, b.epub_key, b.spoken, r.audio_key as recap from pages p left join publications b on b.page_id = p.id left join recaps r on r.page_id = p.id where p.reader_id = ${OWNER}`
const stale = await sql`select audio_key from segments where page_id = any(${old.map((o) => o.id)}::uuid[])`

let previous: string | null = null
const made: string[] = []
for (const [n, id] of ['hi1', 'hi2'].entries()) {
  const s = samples.find((x) => x.id === id)!
  const [page]: Record<string, any>[] = await sql`insert into pages (reader_id, previous_id, sample_id, book_title, author, language, source_url, rights_basis, status)
    values (${OWNER}, ${previous}, ${id}, ${s.title}, ${s.author}, ${LANG}, ${s.sourceUrl}, 'public-domain', 'reading') returning id`
  const list = splitSentences(s.text)
  for (const [position, text] of list.entries()) await sql`insert into sentences (page_id, position, paragraph, text, original_text) values (${page.id}, ${position}, 0, ${text}, ${text})`
  const spoken = await Promise.all(list.map(async (text) => {
    const wav = await speak(text, LANG)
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
  const publicId = `${SAMPLE_BOOK}${n ? `-${n + 1}` : ''}-${Date.now().toString(36)}`
  await publishPage(full, { title: TITLES[n], reader: '', synthetic: true, publicId }, free)
  if (n === 0) {
    const [pcm, insights] = await Promise.all([speak(RECAP, LANG).then(readWav), insightsFor(full.page, full.sentences, free)])
    const scores = await covered(RECAP, insights.points.map((p) => p.point))
    await sql`insert into recaps (page_id, audio_key, text, points) values (${page.id}, ${await save('recaps', await encodeMp3(pcm), 'audio/mpeg', 'mp3')}, ${RECAP}, ${JSON.stringify(insights.points.map((p, i) => ({ ...p, covered: scores[i] >= 0.5 })))}::jsonb)`
  }
  previous = page.id
  made.push(page.id)
  console.log(TITLES[n], 'published')
}
// Swap the new sample in only once both pages exist, so the public link never breaks.
await sql.transaction([
  sql`delete from pages where reader_id = ${OWNER} and not (id = any(${made}::uuid[]))`,
  sql`update publications set public_id = ${SAMPLE_BOOK} where page_id = ${made[0]}`,
  sql`update publications set public_id = ${`${SAMPLE_BOOK}-2`} where page_id = ${made[1]}`,
])
await remove([...old.flatMap((o) => [o.audio_key, o.epub_key, o.recap, ...Object.values((o.spoken ?? {}) as object)]), ...stale.map((x) => x.audio_key)])
console.log('/listen/' + SAMPLE_BOOK)
