import assert from 'node:assert/strict'
import { test } from 'node:test'
import { unzipSync } from 'fflate'
import { assemble, encodeMp3 } from '../lib/book.ts'
import { consentHeard, PHRASES } from '../lib/consent.ts'
import { buildEpub, esc } from '../lib/epub.ts'
import { grounded } from '../lib/insights.ts'
import { blocksToSentences, plain, sniff } from '../lib/intake.ts'
import type { Lang } from '../lib/languages.ts'
import { clipsOf } from '../lib/reading.ts'
import { saysTheSentence } from '../lib/repair.ts'
import { displayWords } from '../lib/text.ts'
import { level, readWav, resample, seconds, splitQuiet, writeWav, type Pcm } from '../lib/wav.ts'

const tone = (s: number, amp: number, rate = 24000): Pcm => ({ rate, data: Int16Array.from({ length: Math.round(s * rate) }, (_, i) => Math.sin(i * 0.06) * amp) })
const say = (text: string, from = 0) => displayWords(text).map((t, i) => ({ text: t, start: from + i * 0.5, end: from + i * 0.5 + 0.4 }))

test('a WAV survives writing and reading, and anything else is refused', () => {
  const p = tone(0.5, 9000)
  assert.deepEqual(readWav(writeWav(p)), p)
  assert.throws(() => readWav(new Uint8Array(100)))
  assert.throws(() => readWav(new TextEncoder().encode('<html>'.repeat(20))))
  assert.ok(Math.abs(seconds(resample(tone(2, 5000, 48000), 24000)) - 2) < 0.001)
})
test('long recordings are split under 28 seconds and lose nothing', () => {
  const parts = splitQuiet(tone(60, 4000))
  assert.ok(parts.every((p) => seconds(p) <= 28.01))
  assert.ok(Math.abs(parts.reduce((n, p) => n + seconds(p), 0) - 60) < 0.01)
})
test('clips take in 120 ms of air but never a neighbouring word', () => {
  const heard = [{ text: 'a', start: 0.5, end: 1 }, { text: 'b', start: 1.05, end: 1.5 }, { text: 'c', start: 1.55, end: 2 }]
  const [clip] = clipsOf([{ st: 'ok', key: 'k', a: 1, b: 1 }], { k: heard })
  assert.ok(clip.start >= 1 && clip.start <= 1.05 && clip.end >= 1.5 && clip.end <= 1.55, JSON.stringify(clip))
  const joined = clipsOf([0, 1, 2].map((i) => ({ st: 'ok' as const, key: 'k', a: i, b: i })), { k: heard })
  assert.equal(joined.length, 1)
  assert.ok(Math.abs(joined[0].start - 0.38) < 1e-9 && Math.abs(joined[0].end - 2.12) < 1e-9)
})
test('the timeline matches the finished audio, and a quiet sentence is lifted to the others', async () => {
  const sentence = (id: string, paragraph = 0) => ({ id, text: id, paragraph })
  const { pcm, timeline } = assemble([
    { sentence: sentence('one'), clips: [{ key: 'a', start: 0, end: 2 }], repaired: false },
    { sentence: sentence('two'), clips: [{ key: 'b', start: 0, end: 1 }], repaired: true },
    { sentence: sentence('three', 1), clips: [{ key: 'a', start: 1, end: 2 }], repaired: false },
  ], { a: tone(2, 6000), b: tone(1, 1200) })
  assert.deepEqual(timeline.map((t) => [t.start, t.end].map((x) => +x.toFixed(3))), [[0.2, 2.2], [2.5, 3.5], [4.2, 5.2]])
  assert.ok(Math.abs(seconds(pcm) - 5.6) < 0.001)
  const part = (t: (typeof timeline)[0]) => level({ rate: pcm.rate, data: pcm.data.slice(t.start * pcm.rate, t.end * pcm.rate) })
  assert.ok(Math.abs(part(timeline[0]) / part(timeline[1]) - 1) < 0.1)
  const mp3 = await encodeMp3(pcm)
  assert.ok(Math.abs((mp3.length * 8) / 64000 - 5.6) < 0.15, 'an MP3 at 64 kbit/s is as long as its audio')
})
test('an EPUB opens with an uncompressed mimetype and escapes what the page says', () => {
  const bytes = buildEpub({
    id: 'x', title: 'A & <b>', bookTitle: 'Book', author: '', language: 'hi', reader: 'R "Q"', sourceUrl: null, rights: 'PD', synthetic: false, modified: new Date(0),
    timeline: [{ id: '1', text: '<script>alert(1)</script>', paragraph: 0, repaired: true, start: 0.2, end: 1 }], audio: new Uint8Array(8), seconds: 1, previously: null,
    labels: { previously: '', about: 'About', contents: 'C', readBy: '', source: '', rights: 'Rights', repairs: 'Repaired', noRepairs: '' },
  })
  const text = new TextDecoder('latin1').decode(bytes.slice(0, 80))
  assert.equal(text.slice(30, 58), 'mimetypeapplication/epub+zip')
  assert.equal(bytes[8] | (bytes[9] << 8), 0, 'stored, not compressed')
  const files = unzipSync(bytes), page = new TextDecoder().decode(files['EPUB/page.xhtml'])
  assert.ok(!page.includes('<script>') && page.includes('&lt;script&gt;'))
  assert.ok(new TextDecoder().decode(files['EPUB/about.xhtml']).includes('<li>&lt;script&gt;'), 'the repaired sentence is listed')
  assert.equal(esc(`<'"&\u0001`), '&lt;&#39;&quot;&amp;')
})
test('consent needs all three new words, in order, and the sentence', () => {
  for (const lang of Object.keys(PHRASES) as Lang[]) {
    const { say: phrase, words } = PHRASES[lang], w = [words[0], words[4], words[7]]
    assert.ok(consentHeard(say(`${phrase} ${w.join(' ')}`), lang, w), lang)
    assert.ok(!consentHeard(say(phrase), lang, w), `${lang}: without the words`)
    assert.ok(!consentHeard(say(`${phrase} ${[w[1], w[0], w[2]].join(' ')}`), lang, w), `${lang}: wrong order`)
    assert.ok(!consentHeard(say(w.join(' ')), lang, w), `${lang}: without the permission`)
  }
})
test('a repair is used only when it says the sentence', () => {
  const s = 'गाँव में कितनी हलचल है।'
  assert.ok(saysTheSentence(s, say('गांव में कितनी हलचल है'), 'hi-IN'))
  assert.ok(!saysTheSentence(s, say('गांव में हलचल है'), 'hi-IN'))
  assert.ok(!saysTheSentence(s, say('गांव में कितनी शांति है'), 'hi-IN'))
})
test('a recap point needs a quote that is really on the page', () => {
  const page = 'आज ईद आयी है। गाँव में कितनी हलचल है।'
  const g = grounded({ title: 'ईद', points: [{ point: 'a', quote: 'गाँव में कितनी हलचल' }, { point: 'b', quote: 'गाँव में बाढ़ आयी' }, { point: 'c' }, 'x'] }, page)
  assert.deepEqual(g.points.map((p) => p.point), ['a'])
  assert.deepEqual(grounded('nonsense', page).points, [])
})
test('page furniture is dropped and hyphenated line ends are joined', () => {
  const box: [number, number, number, number] = [0, 0, 1, 1]
  const out = blocksToSentences([{ text: 'भाग तीन', tag: 'header', order: 0, box }, { text: 'ईद-\nगाह जाने की तैयारी है। सब खुश हैं।', tag: 'paragraph', order: 1, box }, { text: '12', tag: 'page-number', order: 2, box }])
  assert.deepEqual(out.map((s) => s.text), ['ईदगाह जाने की तैयारी है।', 'सब खुश हैं।'])
  assert.equal(plain('<p>a &amp; b</p>'), 'a & b')
  assert.deepEqual([out[0].box?.[1], out.at(-1)!.box?.[3]], [0, 1])
  assert.equal(out[0].box?.[3], out[1].box?.[1], 'each sentence has its own part of the paragraph')
  assert.equal(blocksToSentences([{ text: 'पहला वाक्य है।', tag: 'table', order: 0, box }]).length, 1, 'prose tagged as a table is kept')
})
test('files are known by their bytes, not their names', () => {
  assert.equal(sniff(new Uint8Array([0xff, 0xd8, 0xff, 0]))?.ext, 'jpg')
  assert.equal(sniff(new TextEncoder().encode('%PDF-1.7'))?.ext, 'pdf')
  assert.equal(sniff(new TextEncoder().encode('<svg onload=x>')), null)
})
