// Makes the finished sample: two linked Hindi pages with a recap between them, read by a computer
// voice and labelled so everywhere. It runs the same code as a real reading. Safe to run again.
//   node --env-file=.env --env-file-if-exists=.env.local scripts/make-sample.ts
import { encodeMp3 } from '../lib/book.ts'
import { db } from '../lib/db.ts'
import { remove, save } from '../lib/files.ts'
import { computerPage, free } from './computer-page.ts'
import { SAMPLE_BOOK } from '../lib/sample-book.ts'
import { covered, speak } from '../lib/sarvam.ts'
import { insightsFor } from '../lib/insights.ts'
import { readWav } from '../lib/wav.ts'

process.env.QUIET = '1'
const OWNER = '00000000-0000-4000-8000-000000000001' // no browser can hold this id, so nobody can edit the sample
const LANG = 'hi-IN'
const TITLES = ['ईद की सुबह', 'ईदगाह जाने की तैयारी']
const RECAP = 'रमजान के तीस रोजों के बाद ईद आई है। गाँव में बड़ी चहल-पहल है और सब ईदगाह जाने की तैयारी कर रहे हैं।'
const sql = db()

const old = await sql`select p.id, b.audio_key, b.epub_key, b.spoken, r.audio_key as recap from pages p left join publications b on b.page_id = p.id left join recaps r on r.page_id = p.id where p.reader_id = ${OWNER}`
const stale = await sql`select audio_key from segments where page_id = any(${old.map((o) => o.id)}::uuid[])`

let previous: string | null = null
const made: string[] = []
for (const [n, id] of ['hi1', 'hi2'].entries()) {
  const full = await computerPage(OWNER, id, { title: TITLES[n], previous, publicId: `${SAMPLE_BOOK}${n ? `-${n + 1}` : ''}-${Date.now().toString(36)}` }), page = full.page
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
