// Runs Document AI on the sample scans and compares the text with the proofread transcription.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { parsePage, parsed } from '../lib/sarvam.ts'
import { blocksToSentences, plain } from '../lib/intake.ts'
import { displayWords, norm } from '../lib/text.ts'
import { align } from '../lib/align.ts'
import type { Lang } from '../lib/languages.ts'

process.env.QUIET = '1'
const files = readdirSync('.data/scans').filter((f) => f.endsWith('.jpg'))
await Promise.all(files.map(async (f) => {
  const lang = f.slice(5, 10) as Lang, t = Date.now()
  const job = await parsePage(new Uint8Array(readFileSync(`.data/scans/${f}`)), f, 'image/jpeg', lang)
  let r = await parsed(job)
  while (r.state === 'working') { await new Promise((s) => setTimeout(s, 2000)); r = await parsed(job) }
  if (r.state !== 'done') return console.log(f, r.state)
  writeFileSync(`.data/scans/${f}.json`, JSON.stringify(r.blocks, null, 1))
  const got = blocksToSentences(r.blocks)
  const words = got.flatMap((s) => displayWords(s.text))
  const truth = displayWords(plain(readFileSync(`.data/scans/${f.replace('.jpg', '.txt')}`, 'utf8')))
  const a = align(words, truth.map((text) => ({ text, start: 0, end: 0 })), 0, lang, { only: [0, words.length] })
  const bad = a.matches.filter((m) => m.state !== 'ok')
  console.log(`${f}: ${((Date.now() - t) / 1000).toFixed(1)}s, ${got.length} sentences, ${words.length} words, ${bad.length} differ, tags: ${[...new Set(r.blocks.map((b) => b.tag))]}`)
  for (const m of bad.slice(0, 14)) console.log(`   scan "${words[m.page]}"  print "${m.from < 0 ? '' : truth.slice(m.from, m.to + 1).join(' ')}"`)
}))
void norm
