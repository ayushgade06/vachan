import test from 'node:test'
import assert from 'node:assert/strict'
import { align, editDistance } from '../lib/align.ts'
import { displayWords, norm, splitSentences } from '../lib/text.ts'
import type { Lang } from '../lib/languages.ts'

const PAGE = 'हामिद ने चिमटा उठाया और दुकानदार से पूछा यह कितने का है दुकानदार ने उसकी ओर देखा और कहा यह तुम्हारे काम का नहीं है जी'.split(' ')
const say = (s: string) => s.split(' ').map((text, i) => ({ text, start: i * 0.4, end: i * 0.4 + 0.35 }))
const run = (s: string, cursor = 0, sentenceStart = 0) => align(PAGE, say(s), cursor, 'hi-IN', { sentenceStart })
const states = (a: ReturnType<typeof run>) => a.matches.map((m) => `${m.page}:${m.state}`).join(' ')

test('a correct reading matches every word and moves the cursor', () => {
  const a = run('हामिद ने चिमटा उठाया')
  assert.equal(states(a), '0:ok 1:ok 2:ok 3:ok')
  assert.equal(a.cursor, 4)
})
test('a skipped word is found', () => {
  assert.equal(states(run('हामिद ने उठाया और')), '0:ok 1:ok 2:skipped 3:ok 4:ok')
})
test('a skip at the join between two segments is found', () => {
  assert.equal(states(run('दुकानदार से पूछा यह', 4)), '4:skipped 5:ok 6:ok 7:ok 8:ok')
})
test('a changed word differs and keeps what was heard', () => {
  const a = run('हामिद ने खिलौना उठाया')
  assert.equal(states(a), '0:ok 1:ok 2:differs 3:ok')
  assert.equal(a.matches[2].from, 2)
})
test('a restart keeps the latest reading and reports no extra words', () => {
  const a = run('हामिद ने चिमटा हामिद ने चिमटा उठाया')
  assert.equal(states(a), '0:ok 1:ok 2:ok 3:ok')
  assert.equal(a.matches[0].from, 3)
  assert.equal(a.extras.length, 0)
})
test('a false start is not an extra word', () => {
  assert.equal(run('हामिद ने चिम चिमटा उठाया').extras.length, 0)
})
test('going back to the start of the sentence does not lose the place', () => {
  const a = run('यह कितने का है दुकानदार', 11, 8)
  assert.equal(a.matches[0].page, 8)
  assert.equal(a.cursor, 13)
})
test('compounds join and split', () => {
  const page = ['घर', 'वाले', 'आए', 'राजमहल', 'में']
  assert.equal(align(page, say('घरवाले आए राज महल में'), 0, 'hi-IN').matches.every((m) => m.state === 'ok'), true)
})
test('an extra word is reported with its position', () => {
  const a = run('हामिद ने लोहे चिमटा उठाया')
  assert.deepEqual(a.extras, [{ heard: 2, before: 2 }])
})
test('talking about something else does not move the cursor', () => {
  const a = run('चलो खाना खाने चलते हैं बहुत भूख लगी', 4)
  assert.equal(a.offPage, true)
  assert.equal(a.cursor, 4)
})
test('jumping a line marks the line as skipped', () => {
  const a = run('यह तुम्हारे काम का नहीं है', 4)
  assert.equal(a.matches.filter((m) => m.state === 'skipped').length, 15)
  assert.equal(a.matches.at(-1)!.page, 24)
})
test('one common word does not cause a jump', () => {
  const a = run('हामिद ने', 0)
  assert.equal(a.cursor, 2)
})
test('a single sentence can be read again on its own', () => {
  const a = align(PAGE, say('दुकानदार ने उसकी देखा'), 0, 'hi-IN', { only: [12, 17] })
  assert.equal(states(a), '12:ok 13:ok 14:ok 15:skipped 16:ok')
})
test('edit distance is a share of the longer word', () => {
  assert.equal(editDistance('abcd', 'abxd'), 0.25)
  assert.equal(editDistance('a', 'a'), 0)
})

const SAME: [Lang, string, string][] = [
  ['hi-IN', 'हिन्दी', 'हिंदी'], ['hi-IN', 'आयी', 'आई।'], ['hi-IN', 'गये,', 'गए'], ['hi-IN', 'चाँद', 'चांद'], ['hi-IN', 'ज़मीन', 'जमीन'],
  ['mr-IN', 'केलें', 'केले'], ['mr-IN', 'नाहीं', 'नाही'], ['mr-IN', 'करायाचें !', 'करायचे'], ['mr-IN', 'म्हणायाचे.', 'म्हणायचे'],
  ['mr-IN', 'या', 'ह्या'], ['mr-IN', 'यांना', 'ह्यांना'], ['mr-IN', 'नांव', 'नाव'], ['mr-IN', 'माटेगांवकर,', 'माटेगावकर'], ['bn-IN', 'চাঁদ', 'চাংদ'], ['ml-IN', 'അവൻ', 'അവന്‍'],
  ['pa-IN', 'ਸਿੰਘ', 'ਸਿਂਘ'], ['te-IN', 'అందం', 'అన్దం'], ['hi-IN', '१९३६', '1936'],
]
for (const [lang, a, b] of SAME) test(`${a} and ${b} fold together`, () => assert.equal(norm(a, lang), norm(b, lang)))
test('real differences survive folding', () => {
  assert.notEqual(norm('है', 'hi-IN'), norm('हैं', 'hi-IN'))
  assert.notEqual(norm('ये', 'hi-IN'), norm('ए', 'hi-IN'))
  assert.notEqual(norm('পড়া', 'bn-IN'), norm('পরা', 'bn-IN'))
  for (const [x, y] of [['रोगांवर', 'रोगावर'], ['भावांवर', 'भावावर'], ['गायचा', 'गायीचा'], ['आम्ही', 'आम्हाला'], ['म्हणायचे', 'म्हणण्याचे'], ['एवढ्यांचे', 'एवढ्याचे'], ['हया', 'या']]) assert.notEqual(norm(x, 'mr-IN'), norm(y, 'mr-IN'), x)
})
test('an old spelling in an old book earns no mark', () => {
  assert.equal(states(align(['आग्रहहि', 'करायचे', 'नाहीत'], say('आग्रही करायचे नाहीत'), 0, 'mr-IN')), '0:ok 1:ok 2:ok')
})

const SPLIT: [string, number][] = [
  ['रोज़े खत्म हुए। ईद आई! कितना सुहाना है? हाँ', 4],
  ['त्याने विचारले, "कुठे जातोस?" तो म्हणाला, "घरी."', 2],
  ['সে বলিল। আমি যাইব না!', 2],
  ['அவன் வந்தான். அவள் போனாள்.', 2],
  ['అతను వచ్చాడు. ఆమె వెళ్ళింది.', 2],
  ['डॉ. राव आए। वे बैठे।', 2],
]
for (const [t, n] of SPLIT) test(`splits "${t.slice(0, 18)}…" into ${n}`, () => assert.equal(splitSentences(t).length, n, JSON.stringify(splitSentences(t))))
test('nothing is lost when splitting', () => {
  const t = 'उसने कहा — "चलो!" फिर वह गया। … और बस।'
  assert.equal(splitSentences(t).join(' ').replace(/\s/g, ''), t.replace(/\s/g, ''))
})
test('loose punctuation is not a word', () => {
  assert.deepEqual(displayWords('हाँ — चलो "जी"'), ['हाँ —', 'चलो', '"जी"'])
})

test('numerals and foreign words are not judged by ear', () => {
  const a = align(['सन्', '1936', 'में', 'Number', 'आया'], say('सन् उन्नीस सौ छत्तीस में नंबर आया'), 0, 'hi-IN')
  assert.ok(a.matches.every((m) => m.state === 'ok'))
  assert.equal(a.extras.length, 0)
})
test('vowel length alone is not a misreading, except in short words', () => {
  assert.equal(align(['काम', 'सुरु', 'झाले'], say('काम सुरू झाले'), 0, 'mr-IN').matches[1].state, 'ok')
  assert.equal(align(['उसने', 'कहा', 'कि', 'हाँ'], say('उसने कहा की हाँ'), 0, 'hi-IN').matches[2].state, 'differs')
})
