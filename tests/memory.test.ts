import assert from 'node:assert/strict'
import test from 'node:test'
import { gaps } from '../lib/gaps.ts'
import { grounded } from '../lib/insights.ts'
import samples from '../lib/samples.json' with { type: 'json' }
import type { Lang } from '../lib/languages.ts'
import { cleanPlan, evenings, fresh, hours } from '../lib/plan.ts'
import { displayWords, norm, splitSentences } from '../lib/text.ts'

test('a missing word can be put back, stands once on the page, and has two wrong neighbours', () => {
  for (const s of samples) {
    const lines = splitSentences(s.text), found = gaps(lines, s.lang as Lang)
    assert.ok(found.length >= 1, `${s.id} has no line to ask about`)
    for (const g of found) {
      assert.ok(lines.some((l) => displayWords(l).join(' ') === g.before + g.word + g.after), `${s.id}: ${g.before}[${g.word}]${g.after}`)
      assert.equal(new Set(g.options).size, 3)
      assert.ok(g.options.includes(g.word))
      assert.equal(displayWords(s.text).filter((w) => norm(w, s.lang as Lang) === norm(g.word, s.lang as Lang)).length, 1)
    }
  }
})
test('each return asks about other lines, and a short page asks about none', () => {
  const lines = splitSentences(samples[0].text)
  assert.notDeepEqual(gaps(lines, 'hi-IN', 0).map((g) => g.word), gaps(lines, 'hi-IN', 1).map((g) => g.word))
  assert.deepEqual(gaps(['आज ईद है।'], 'hi-IN'), [])
})
test('a "why" is kept only if the page itself answers it', () => {
  const page = 'लड़के सबसे ज्यादा प्रसन्न हैं। आज वे ईदगाह जायँगे।'
  assert.deepEqual(grounded({ title: 'x', points: [], why: { question: 'लड़के क्यों प्रसन्न हैं?', quote: 'आज वे ईदगाह जायँगे' } }, page).why, { question: 'लड़के क्यों प्रसन्न हैं?', quote: 'आज वे ईदगाह जायँगे' })
  assert.equal(grounded({ why: { question: 'लड़के क्यों प्रसन्न हैं?', quote: 'उन्हें मिठाई मिली' } }, page).why, undefined)
  assert.equal(grounded({ why: 'x' }, page).why, undefined)
})
const now = new Date('2026-12-28T21:00:00+05:30')
test('a plan needs a book, a real day within a year, and an hour', () => {
  const p = { title: ' Idgah ', by: '2027-01-31', at: '20:30', after: 'After dinner' }
  assert.deepEqual(cleanPlan(p, now), { ...p, title: 'Idgah' })
  for (const bad of [{ title: '' }, { by: '2026-12-27' }, { by: '2027-02-30' }, { by: '2029-01-01' }, { at: '25:00' }, { at: '' }]) assert.equal(cleanPlan({ ...p, ...bad }, now), null, JSON.stringify(bad))
  assert.equal(cleanPlan(null, now), null)
})
test('evenings count today and the last day, and the hour that has passed waits for tomorrow', () => {
  assert.deepEqual(['2026-12-28', '2026-12-29', '2027-01-31', '2026-12-01'].map((d) => evenings(d, now)), [1, 2, 35, 0])
  const h = hours({ title: 'x', by: '2027-01-31', at: '20:30', after: '' }, now)
  assert.deepEqual([h.first, h.last].map((d) => d.toISOString()), ['2026-12-29T15:00:00.000Z', '2027-01-31T15:00:00.000Z'])
})
test('Mondays and 1 January in India are fresh starts', () => {
  assert.equal(fresh(now), 'monday')
  assert.equal(fresh(new Date('2026-12-28T19:00:00Z')), null) // already Tuesday in India
  assert.equal(fresh(new Date('2026-12-31T19:00:00Z')), 'newYear')
})
