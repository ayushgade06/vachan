// Makes the example at /example: one short passage read by a computer voice with three planted mistakes.
// The marks, the retelling and its score are what the app itself answered, saved once so that watching is free.
//   node --env-file=.env --env-file-if-exists=.env.local scripts/make-example.ts
import { writeFileSync } from 'node:fs'
import samples from '../lib/samples.json' with { type: 'json' }
import { encodeMp3 } from '../lib/book.ts'
import type { Page, Sentence } from '../lib/db.ts'
import { insightsFor } from '../lib/insights.ts'
import { applyReading } from '../lib/reading.ts'
import { covered, dictate, speak, transcribe, type Meter } from '../lib/sarvam.ts'
import { displayWords, splitSentences } from '../lib/text.ts'
import { concat, readWav, resample, seconds, silence, writeWav, type Pcm } from '../lib/wav.ts'

process.env.QUIET = '1'
const LANG = 'hi-IN', free: Meter = (_s, _p, call) => call()
const source = samples.find((s) => s.id === 'hi1')!
const book = splitSentences(source.text).slice(0, 3) // how the story opens
const printed = book.map((s) => s.replace('अजीब रौनक', 'अजीव रौनक')) // a scan that took ब for व
const said = book.map((s) => s.replace('सुहावना', 'सुंदर').replace('पूरे ', '')) // a slip, and a word left out
const RECAP = 'रमजान के तीस दिन बाद आज ईद आई है। सुबह बहुत सुंदर है।'

const rows = printed.map((text, i) => ({ id: `s${i}`, position: i, paragraph: 0, text, original_text: text, reading: [], block_box: null })) as unknown as Sentence[]
const say = async (text: string) => readWav(await speak(text, LANG))
const hear = async (p: Pcm) => { const small = resample(p, 16000); return transcribe(writeWav(small), seconds(small), LANG) }
const gap = silence(0.45, 24000)

const [parts, retold, insights] = await Promise.all([
  Promise.all(said.map(say)), say(RECAP),
  insightsFor({ id: crypto.randomUUID(), language: LANG } as Page, book.map((text) => ({ text })) as Sentence[], free),
])
const whole = concat([gap, ...parts.flatMap((p) => [p, gap])])
const r = await applyReading(rows, 0, await hear(whole), 'example', LANG, free)
console.log(r.mismatches)

// Each sentence that the reader got wrong is read again, and must come back clean. The other one needs the page corrected.
const slips = rows.filter((x, i) => said[i] !== book[i]).map((x) => x.id)
const again = await Promise.all(slips.map(async (id) => {
  const i = Number(id.slice(1)), pcm = await say(book[i])
  const left = await applyReading(rows, 0, await hear(pcm), 'example', LANG, free, id)
  return { id, pcm, left: left.mismatches }
}))
const told = await dictate(writeWav(resample(retold, 16000)), seconds(retold), LANG)
const scores = await covered(told, insights.points.map((p) => p.point))

const found = r.mismatches.map((m) => `${m.sentence_id}:${m.page_word}>${m.heard_word}`)
const planted = r.mismatches.length === 3 && ['सुहावना', 'पूरे', 'अजीव'].every((w) => r.mismatches.some((m) => m.page_word.startsWith(w)))
if (!planted || again.some((a) => a.left.length)) { console.log('Not saved. Found', found, 'after rereading', again.map((a) => a.left)); process.exit(1) }

const files: [string, Pcm][] = [['reading', whole], ['recap', retold], ...again.map((a) => [`again-${a.id}`, a.pcm] as [string, Pcm])]
await Promise.all(files.map(async ([name, pcm]) => writeFileSync(`public/help/example-${name}.mp3`, await encodeMp3(pcm))))
writeFileSync('lib/example.json', JSON.stringify({
  title: source.title, author: source.author, sourceUrl: source.sourceUrl,
  sentences: rows.map((s) => {
    const read = r.readings.find((x) => x.sentence_id === s.id)!.reading
    return { id: s.id, words: displayWords(s.text).map((text, i) => ({ text, s: read[i]?.s ?? null, e: read[i]?.e ?? null })) }
  }),
  marks: r.mismatches.map((m) => ({ sentence: m.sentence_id, word: m.word_index, page: m.page_word, heard: m.heard_word, verdict: m.verdict })),
  recap: { text: told, points: insights.points.map((p, i) => ({ ...p, covered: scores[i] >= 0.5 })) },
}, null, 2) + '\n')
console.log('saved', found, told, insights.points, scores)
