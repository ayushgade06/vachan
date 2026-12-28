// Makes the example club: the five Hindi pages of Idgah, each read by a different computer voice and labelled so. Safe to run again.
// Also speaks the notice for a page nobody has read yet, once per language, and the second reader in the example.
//   node --env-file=.env scripts/make-club.ts [clips]
import { writeFileSync } from 'node:fs'
import { encodeMp3 } from '../lib/book.ts'
import { db } from '../lib/db.ts'
import { remove } from '../lib/files.ts'
import { dictionary } from '../lib/i18n.ts'
import { LANGS, type Lang } from '../lib/languages.ts'
import { pageFiles } from '../lib/pages.ts'
import { EXAMPLE_CLUB } from '../lib/sample-book.ts'
import samples from '../lib/samples.json' with { type: 'json' }
import { speak } from '../lib/sarvam.ts'
import { splitSentences } from '../lib/text.ts'
import { readWav } from '../lib/wav.ts'
import { computerPage } from './computer-page.ts'

process.env.QUIET = '1'
const OWNER = '00000000-0000-4000-8000-000000000002' // no browser can hold this id
const PAGES = [
  { id: 'hi1', title: 'ईद की सुबह', speaker: 'simran_hi_narration' },
  { id: 'hi2', title: 'ईदगाह जाने की तैयारी', speaker: 'ratan_hi_documentary' },
  { id: 'hi3', title: 'बच्चों की जल्दी', speaker: 'tanya_hi_narration' },
  { id: 'hi4', title: 'महमूद और मोहसिन के पैसे', speaker: 'mahesh_hi_documentary' },
  { id: 'hi5', title: 'हामिद और दादी अमीना', speaker: 'roopa_hi_narration' },
]
if (process.argv[2] === 'clips') {
  await Promise.all(['en', ...LANGS.map((l) => l.slice(0, 2))].map(async (l) => {
    const wav = await speak(dictionary(l)['club.unreadSpoken'], `${l}-IN` as Lang, undefined, l === 'en' ? { speaker: 'simran_en_narration' } : {})
    writeFileSync(`public/help/unread-${l}.mp3`, await encodeMp3(readWav(wav)))
  }))
  writeFileSync('public/help/example-next.mp3', await encodeMp3(readWav(await speak(splitSentences(samples.find((s) => s.id === 'hi2')!.text)[0], 'hi-IN', undefined, { speaker: PAGES[1].speaker }))))
  process.exit()
}
const sql = db(), old = await sql`select id from pages where reader_id = ${OWNER}`
const files = (await Promise.all(old.map((p) => pageFiles(p.id)))).flat()
const made: string[] = []
for (const [n, p] of PAGES.entries()) {
  made.push((await computerPage(OWNER, p.id, { title: p.title, speaker: p.speaker, publicId: `${EXAMPLE_CLUB}-${n + 1}-${Date.now().toString(36)}` })).page.id)
  console.log(p.title)
}
const [club] = await sql`insert into clubs (public_id, invite, host, name, language, title, author, example) values (${EXAMPLE_CLUB}, ${crypto.randomUUID()}, ${OWNER}, 'ईदगाह: साथ-साथ पढ़ें', 'hi-IN', 'ईदगाह', 'प्रेमचंद', true)
  on conflict (public_id) do update set name = excluded.name returning id`
await sql.transaction([
  ...made.map((page, i) => sql`insert into club_pages (club_id, position, sample_id, title, claimed_by, claimed_at, page_id) values (${club.id}, ${i}, ${PAGES[i].id}, ${PAGES[i].title}, ${OWNER}, now(), ${page}) on conflict (club_id, position) do update set page_id = excluded.page_id, title = excluded.title`),
  sql`delete from pages where reader_id = ${OWNER} and not (id = any(${made}::uuid[]))`,
])
await remove(files)
console.log('/club/' + EXAMPLE_CLUB)
