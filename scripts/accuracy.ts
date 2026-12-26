// Rebuilds the accuracy table: npm run accuracy
// Every API answer is cached in .data/accuracy, so a second run makes no calls.
//
// Real voices: Google FLEURS test clips (rules were tuned on the separate dev clips) (CC-BY 4.0), different people, phone and laptop microphones.
// The audio is left alone and the *page* is changed, which makes the reading wrong in a known place.
// Slips: Bulbul voices really say the wrong word, which tests whether recognition hides it.

import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { align, editDistance, type Heard } from '../lib/align.ts'
import { displayWords, norm } from '../lib/text.ts'
import { concat, readWav, seconds, slice, writeWav, type Pcm } from '../lib/wav.ts'
import { judge, speak, transcribe, type Dispute } from '../lib/sarvam.ts'
import { decide } from '../lib/verdict.ts'
import type { Lang } from '../lib/languages.ts'

process.env.QUIET = '1'
const DIR = '.data/accuracy'
mkdirSync(DIR, { recursive: true })
let calls = 0
async function cached<T>(key: unknown, make: () => Promise<T>): Promise<T> {
  const f = `${DIR}/${createHash('sha1').update(JSON.stringify(key)).digest('hex')}.json`
  if (existsSync(f)) return JSON.parse(readFileSync(f, 'utf8'))
  calls++
  let v: T
  for (let wait = 4000; ; wait *= 1.5) {
    try { v = await make(); break } catch (e) {
      if ((e as { status?: number }).status !== 429 || wait > 30000) throw e
      await new Promise((r) => setTimeout(r, wait * (0.7 + Math.random() * 0.6)))
    }
  }
  writeFileSync(f, JSON.stringify(v))
  return v
}
async function pool<T, R>(items: T[], n: number, fn: (t: T, i: number) => Promise<R>) {
  const out: R[] = []
  let next = 0
  await Promise.all(Array.from({ length: n }, async () => {
    while (next < items.length) { const i = next++; out[i] = await fn(items[i], i) }
  }))
  return out
}
let seed = 7
const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)

type Clip = { lang: Lang; id: string; gender: string; words: string[]; pcm: Pcm }
const SPLIT = process.argv[2] === 'dev' ? 'dev' : 'test' // rules were tuned on dev; the published table is test
const clips: Clip[] = []
for (const [dir, lang] of [['hi_in', 'hi-IN'], ['mr_in', 'mr-IN']] as const) {
  for (const line of readFileSync(`.data/fleurs/${dir}/${SPLIT}.tsv`, 'utf8').split('\n')) {
    const c = line.split('\t')
    const f = `.data/fleurs/${dir}/${SPLIT}/${c[1]}`
    if (c.length < 7 || !existsSync(f)) continue
    let pcm: Pcm
    try { pcm = readFleurs(readFileSync(f)) } catch { continue } // the archive was cut mid-file
    if (seconds(pcm) < 28) clips.push({ lang, id: c[1], gender: c[6].trim(), words: displayWords(c[2]), pcm })
  }
}
function readFleurs(b: Buffer): Pcm { // FLEURS is 32-bit float WAV
  const at = b.indexOf('data') + 8
  if (b.readUInt32LE(at - 4) > b.length - at) throw new Error('cut off')
  if (b.readUInt16LE(20) !== 3) return readWav(b)
  const n = Math.min(b.readUInt32LE(at - 4), b.length - at) >> 2
  return { rate: b.readUInt32LE(24), data: Int16Array.from({ length: n }, (_, i) => Math.max(-1, Math.min(1, b.readFloatLE(at + i * 4))) * 32767) }
}
/** Brown noise plus a fan-like hum, at a set signal-to-noise ratio. */
function noisy(p: Pcm, snr: number): Pcm {
  let b = 0
  const noise = Float64Array.from(p.data, (_, i) => (b = b * 0.97 + (rand() - 0.5)) + 0.4 * Math.sin((i * 2 * Math.PI * 120) / p.rate))
  const pow = (a: ArrayLike<number>) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] ** 2; return s / a.length }
  const g = Math.sqrt(pow(p.data) / pow(noise) / 10 ** (snr / 10))
  return { rate: p.rate, data: p.data.map((s, i) => Math.max(-32768, Math.min(32767, s + noise[i] * g))) }
}

/** The product's own path: align, then rules, then Prism. Returns one state per page word. */
async function read(words: string[], heard: Heard[], lang: Lang, only?: number) {
  const a = align(words, heard, 0, lang, { only: [0, words.length] })
  const state = words.map((): string => (a.offPage ? 'off' : 'ok'))
  if (a.offPage) examples.push(`${lang} OFF PAGE: ${words.join(' ')} || ${heard.map((h) => h.text).join(' ')}`)
  const disputes: (Dispute & { page_i: number })[] = []
  for (const m of a.matches) {
    if (m.state === 'skipped') state[m.page] = 'skipped'
    if (m.state === 'differs' && (only === undefined || only === m.page)) disputes.push({ id: `w${m.page}`, page_i: m.page, page: words[m.page], heard: heard.slice(m.from, m.to + 1).map((h) => h.text).join(' ') })
  }
  if (disputes.length) {
    const ds = disputes.map(({ id, page, heard }) => ({ id, page, heard }))
    const vs = await cached(['prism2', words, ds], () => judge(words.join(' '), ds, lang))
    vs.forEach((v, i) => probs.push(`${lang}\t${v.verdict}\t${v.probability.toFixed(2)}\t${ds[i].page}\t${ds[i].heard}`))
    vs.forEach((v, i) => (state[disputes[i].page_i] = decide(v.verdict, v.probability)))
  }
  return state
}

const LOOKALIKE: Record<string, string> = { म: 'भ', भ: 'म', घ: 'ध', ध: 'घ', व: 'ब', ब: 'व', थ: 'य', य: 'थ', प: 'ष', ष: 'प', ड: 'ङ', ट: 'ठ', ख: 'रव', र: 'स', न: 'त', त: 'न' }
type Row = { set: string; lang: Lang; n: number; good: number }
const rows: Row[] = []
const add = (set: string, lang: Lang, good: number, n = 1) => {
  const r = rows.find((x) => x.set === set && x.lang === lang) ?? (rows.push({ set, lang, n: 0, good: 0 }), rows.at(-1)!)
  r.n += n; r.good += good
}
const examples: string[] = []
const probs: string[] = []
const verdicts: Record<string, Record<string, number>> = {}

const all = clips.flatMap((c, i) => (i % 3 ? [{ c, noise: 0 }] : [{ c, noise: 0 }, { c, noise: 10 }]))
await pool(all, 6, async ({ c, noise }, i) => {
  const lang = c.lang
  const wav = noise ? noisy(c.pcm, noise) : c.pcm
  const heard = await cached(['stt', c.id, noise], () => transcribe(writeWav(wav), seconds(wav), lang))
  const tag = noise ? ' (noise, 10 dB)' : ''

  const base = await read(c.words, heard, lang)
  add('Correct words left unmarked' + tag, lang, base.filter((s) => s === 'ok').length, base.length)
  if (!noise) {
    const a = align(c.words, heard, 0, lang, { only: [0, c.words.length] })
    for (const m of a.matches) if (base[m.page] !== 'ok') examples.push(`${lang} false mark: ${base[m.page]} "${c.words[m.page]}" heard "${heard.slice(m.from, m.to + 1).map((h) => h.text).join(' ')}"`)
  }

  // Only change words that were matched cleanly, so an existing problem is not counted twice.
  const cleanAt = c.words.map((_, k) => k).filter((k) => base[k] === 'ok' && k > 0 && k < c.words.length - 1 && norm(c.words[k], lang).length > 2)
  if (cleanAt.length < 3) return
  const k = cleanAt[(i * 7) % cleanAt.length]
  const other = clips.filter((x) => x.lang === lang && x.id !== c.id)[(i * 13) % 30].words.filter((w) => norm(w, lang).length > 3 && editDistance(norm(w, lang), norm(c.words[k], lang)) > 0.5)
  const swap = other[(i * 5) % other.length]
  if (!swap) return
  const check = async (set: string, words: string[], at: number, test: (s: string) => boolean) => {
    const s = await read(words, heard, lang, at)
    const ok = test(s[at])
    add(set + tag, lang, ok ? 1 : 0)
    ;((verdicts[set] ??= {})[s[at]] ??= 0), verdicts[set][s[at]]++
    if (!ok && !noise) examples.push(`${lang} missed (${set}): "${words[at]}" for "${c.words[k]}" → ${s[at]}`)
  }
  await check('Skipped word caught', c.words.toSpliced(k, 0, swap), k, (s) => s !== 'ok')
  await check('Different word caught', c.words.with(k, swap), k, (s) => s !== 'ok')
  const letters = [...c.words[k]], at = letters.findIndex((x) => LOOKALIKE[x])
  if (at >= 0) await check('Scan error noticed', c.words.with(k, letters.with(at, LOOKALIKE[letters[at]]).join('')), k, (s) => s !== 'ok')
})

// Slips that are really spoken. [correct page, what the voice says, kind]
const SLIPS: [Lang, string, string, string][] = JSON.parse(readFileSync('scripts/slips.json', 'utf8'))
await pool(SLIPS, 4, async ([lang, page, said, kind], i) => {
  const voice = lang === 'hi-IN' ? ['ratan_hi_documentary', 'roopa_hi_narration', 'shilpa_hi_narration'][i % 3] : ['neha_mr_narration', 'nilesh_mr_conversation', 'mrunal_mr_narration'][i % 3]
  const heard = await cached(['slip', lang, said, voice], async () => {
    const wav = readWav(await speak(said, lang, undefined, { speaker: voice }))
    return transcribe(writeWav(wav), seconds(wav), lang)
  })
  const words = displayWords(page), spoken = displayWords(said)
  const s = await read(words, heard, lang)
  const at = words.findIndex((w, j) => w !== spoken[j])
  const ok = kind === 'same' ? s.every((x) => x === 'ok') : s[at] !== 'ok' && s[at] !== undefined
  add(`Synthetic voice: ${kind}`, lang, ok ? 1 : 0)
  if (!ok) examples.push(`${lang} slip missed (${kind}): page "${words[at]}", said "${spoken[at]}", heard "${heard.map((h) => h.text).join(' ')}"`)
})

const sets = [...new Set(rows.map((r) => r.set))].sort()
const cell = (r?: Row) => (r ? `${r.good}/${r.n} (${((100 * r.good) / r.n).toFixed(1)}%)` : 'not tested')
const table = ['| Test | Hindi | Marathi |', '|---|---:|---:|', ...sets.map((s) => `| ${s} | ${cell(rows.find((r) => r.set === s && r.lang === 'hi-IN'))} | ${cell(rows.find((r) => r.set === s && r.lang === 'mr-IN'))} |`)].join('\n')
if (SPLIT === 'test') writeFileSync('docs/accuracy.json', JSON.stringify({ rows, verdicts, clips: { 'hi-IN': clips.filter((c) => c.lang === 'hi-IN').length, 'mr-IN': clips.filter((c) => c.lang === 'mr-IN').length } }, null, 1) + '\n')
writeFileSync(`${DIR}/probs.txt`, probs.join('\n'))
console.log(table, '\n', JSON.stringify(verdicts), `\n${calls} new API calls`)
writeFileSync(`${DIR}/examples.txt`, examples.join('\n'))
void concat; void slice
