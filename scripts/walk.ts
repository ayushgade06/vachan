// Walks a page from choosing to listening through the real API, with a synthetic test voice.
//   node --env-file=.env scripts/walk.ts [base url] [sample ids, comma separated] [--repair] [--recap]
// The voice is Bulbul's, so this checks the pipeline. It is not evidence of accuracy with real readers.
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import samples from '../lib/samples.json' with { type: 'json' }
import type { Lang } from '../lib/languages.ts'
import { speak } from '../lib/sarvam.ts'
import { displayWords, splitSentences } from '../lib/text.ts'
import { concat, readWav, silence, writeWav, type Pcm } from '../lib/wav.ts'

process.env.QUIET = '1'
const args = process.argv.slice(2).filter((a) => !a.startsWith('--')), has = (f: string) => process.argv.includes(f)
const base = args[0] ?? 'http://localhost:3000', ids = (args[1] ?? 'hi1').split(',')
mkdirSync('.data/voice', { recursive: true })

export async function voice(text: string, lang: Lang): Promise<Pcm> {
  const file = `.data/voice/${createHash('sha1').update(lang + text).digest('hex')}.wav`
  if (!existsSync(file)) writeFileSync(file, await speak(text, lang))
  return readWav(new Uint8Array(readFileSync(file)))
}

async function walk(id: string) {
  const s = samples.find((x) => x.id === id)!, lang = s.lang as Lang
  let cookie = ''
  const call = async (path: string, init: RequestInit & { json?: unknown } = {}) => {
    const r = await fetch(base + path, { ...init, headers: { cookie, ...(init.json ? { 'Content-Type': 'application/json' } : {}) }, body: init.json ? JSON.stringify(init.json) : init.body })
    const set = r.headers.get('set-cookie'); if (set) cookie = set.split(';')[0]
    const type = r.headers.get('content-type') ?? ''
    return { status: r.status, body: type.includes('json') ? await r.json() : new Uint8Array(await r.arrayBuffer()), type }
  }
  const audio = (pcm: Pcm, extra: Record<string, string>) => { const f = new FormData(); f.set('audio', new File([writeWav(pcm)], 'a.wav')); for (const [k, v] of Object.entries(extra)) f.set(k, v); return f }
  const log = (...x: unknown[]) => console.log(id, ...x)

  const made = await call('/api/pages', { method: 'POST', json: { sampleId: id } })
  assert.equal(made.status, 201, JSON.stringify(made.body))
  const page = made.body.pageId
  const sentences = splitSentences(s.text.replace(/\n+/g, ' '))

  // One sentence is read with a word left out, on purpose.
  const slip = sentences.findIndex((x) => displayWords(x).length > 5)
  const skipped = displayWords(sentences[slip])[3]
  const said = sentences.map((x, i) => (i === slip ? displayWords(x).filter((_, k) => k !== 3).join(' ') : x))
  const spoken = await Promise.all(said.map((x) => voice(x, lang)))
  const times: number[] = []
  let view: any, sequence = 0
  for (const pcm of spoken) {
    const t = Date.now()
    const r = await call(`/api/pages/${page}/segments`, { method: 'POST', body: audio(pcm, { clientId: crypto.randomUUID(), sequence: String(sequence++) }) })
    assert.equal(r.status, 200, JSON.stringify(r.body))
    times.push(Date.now() - t)
    if (r.body.offPage) log('off page:', r.body.heard)
    view = r.body.page
  }
  times.sort((a, b) => a - b)
  log(`read ${sentences.length} sentences, median ${times[times.length >> 1]} ms, slowest ${times.at(-1)} ms`)
  for (const m of view.marks) log(`  mark ${m.verdict}: page "${m.page}" heard "${m.heard}"`)
  const found = view.marks.find((m: any) => m.verdict === 'skipped' && m.page === skipped)
  log(found ? `  found the skipped word "${skipped}"` : `  MISSED the skipped word "${skipped}"`)

  const refused = await call(`/api/pages/${page}/publish`, { method: 'POST', json: { title: 'x' } })
  assert.equal(refused.status, 409, 'publishing with open marks must be refused')

  if (has('--repair') && found) {
    const v = await call(`/api/voice?language=${lang}`)
    const none = await call(`/api/mismatches/${found.id}/resolve`, { method: 'POST', json: { action: 'repair' } })
    assert.equal(none.body.error.code, 'consent')
    const consent = concat([await voice(v.body.challenge.phrase, lang), silence(0.3, 24000), await voice(v.body.challenge.words.join(', '), lang)])
    const wrong = await call('/api/voice/consent', { method: 'POST', body: audio(await voice(v.body.challenge.phrase, lang), { pageId: page, token: v.body.challenge.token, agreed: 'yes' }) })
    assert.equal(wrong.body.error?.code, 'words', 'consent without the three words must be refused: ' + JSON.stringify(wrong.body))
    const ok = await call('/api/voice/consent', { method: 'POST', body: audio(consent, { pageId: page, token: v.body.challenge.token, agreed: 'yes' }) })
    log('  consent:', ok.status, JSON.stringify(ok.body))
    const t = Date.now()
    const fixed = await call(`/api/mismatches/${found.id}/resolve`, { method: 'POST', json: { action: 'repair' } })
    log(`  repair: ${fixed.status} in ${Date.now() - t} ms`, fixed.body.error ?? '')
    if (fixed.status === 200) {
      view = fixed.body
      for (const take of ['before', 'now']) {
        const a = await call(`/api/pages/${page}/sentences/${found.sentenceId}/audio?take=${take}`)
        assert.equal(a.type, 'audio/wav')
        writeFileSync(`.data/voice/${id}-${take}.wav`, a.body)
      }
    }
  }
  // Any sentence that still has a mark is read again, correctly this time.
  for (const sid of new Set(view.marks.map((m: any) => m.sentenceId))) {
    const x = view.sentences.find((y: any) => y.id === sid)
    const r = await call(`/api/pages/${page}/segments`, { method: 'POST', body: audio(await voice(x.text, lang), { clientId: crypto.randomUUID(), sequence: String(sequence++), sentenceId: String(sid) }) })
    if (r.status === 200) view = r.body.page
    else log('  read again:', r.status, JSON.stringify(r.body))
  }
  for (const m of view.marks) {
    log(`  still marked after reading again (${m.verdict}): page "${m.page}" heard "${m.heard}"; kept`)
    view = (await call(`/api/mismatches/${m.id}/resolve`, { method: 'POST', json: { action: 'keep' } })).body
  }
  const open = view.sentences.flatMap((x: any) => x.states.map((st: string, i: number) => (st === 'ok' ? null : `${x.words[i]}:${st}`))).filter(Boolean)
  if (open.length) log('  OPEN WORDS', open.join(' '))

  if (has('--recap')) {
    const told = sentences.slice(0, 3).join(' ')
    const r = await call(`/api/pages/${page}/recap`, { method: 'POST', body: audio(await voice(told, lang), {}) })
    log('  recap:', r.status, r.body.text ?? r.body.error)
    for (const p of r.body.points ?? []) log(`    ${p.covered ? 'covered' : 'missed '}  ${p.point}   “${p.quote}”`)
  }
  const title = await call(`/api/pages/${page}/publish`)
  const t = Date.now()
  const pub = await call(`/api/pages/${page}/publish`, { method: 'POST', json: { title: title.body.title, readerName: '' } })
  assert.equal(pub.status, 201, JSON.stringify(pub.body))
  log(`  published "${title.body.title}" in ${Date.now() - t} ms:`, JSON.stringify(pub.body))
  const listen = await call(`/api/listen/${pub.body.publicId}`)
  assert.equal(listen.body.timeline.length, view.sentences.length)
  const [mp3, epub] = await Promise.all([call(listen.body.audio), call(listen.body.epub)])
  assert.equal(mp3.type, 'audio/mpeg')
  mkdirSync('.data/books', { recursive: true })
  writeFileSync(`.data/books/${id}.epub`, epub.body); writeFileSync(`.data/books/${id}.mp3`, mp3.body)
  if (!has('--keep')) assert.equal((await call(`/api/pages/${page}`, { method: 'DELETE' })).status, 204)
  assert.equal((await call(`/api/listen/${pub.body.publicId}`)).status, has('--keep') ? 200 : 404)
  return { id, found: !!found, median: times[times.length >> 1], marks: view.marks.length, publicId: pub.body.publicId }
}
const results = await Promise.allSettled(ids.map(walk))
let failed = 0
results.forEach((r, i) => { if (r.status === 'rejected') { failed++; console.log(ids[i], 'FAILED', r.reason.message) } })
console.log(`${ids.length - failed} of ${ids.length} walks finished`)
process.exit(failed ? 1 : 0)
