import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Cutter, type Cut } from '../lib/cutter.ts'
import { concat, seconds, silence, type Pcm } from '../lib/wav.ts'

const RATE = 24000
/** Noisy syllables that rise and fall, like speech. */
const talk = (s: number, level = 6000): Pcm => ({ rate: RATE, data: Int16Array.from({ length: Math.round(s * RATE) }, (_, i) => Math.sin(i * 0.05 + Math.sin(i * 0.013)) * level * (0.45 + 0.55 * Math.abs(Math.sin(i / 2400)))) })
const room = (s: number, level = 40): Pcm => ({ rate: RATE, data: Int16Array.from({ length: Math.round(s * RATE) }, (_, i) => Math.sin(i * 1.7) * level) })
function run(...parts: Pcm[]): Cut[] {
  const { data } = concat(parts), c = new Cutter(RATE), out: (Cut | null)[] = []
  for (let i = 0; i + 480 <= data.length; i += 480) out.push(c.push(data.slice(i, i + 480)))
  return [...out, c.end()].filter((x) => x !== null)
}

test('cuts at a pause and keeps a little sound before the first word', () => {
  const cuts = run(room(2), talk(3), room(0.7), talk(2), room(0.7))
  assert.deepEqual(cuts.map((c) => c.reason), ['pause', 'pause'])
  assert.ok(Math.abs(seconds(cuts[0].pcm) - (0.3 + 3 + 0.45)) < 0.15, String(seconds(cuts[0].pcm)))
})
test('does not cut inside a short breath, or right after one word', () => {
  assert.equal(run(room(1), talk(2), room(0.3), talk(2), room(0.6)).length, 1)
  assert.equal(run(room(1), talk(0.4), room(0.6), talk(2), room(0.6)).length, 1)
})
test('sends nothing for silence, in a quiet or a humming room', () => {
  assert.equal(run(silence(5, RATE)).length, 0)
  assert.equal(run(room(12, 300)).length, 0)
})
test('without a pause it cuts before 20 seconds at the quietest moment, and loses no sound', () => {
  const cuts = run(talk(17), room(0.2), talk(8), room(0.6))
  assert.deepEqual(cuts.map((c) => c.reason), ['length', 'pause'])
  assert.ok(Math.abs(seconds(cuts[0].pcm) - 17.1) < 0.15, String(seconds(cuts[0].pcm)))
  assert.ok(cuts.reduce((n, c) => n + seconds(c.pcm), 0) > 25.5)
})
test('pressing stop in the middle of a sentence keeps the words', () => {
  const cuts = run(room(1), talk(1.5))
  assert.deepEqual(cuts.map((c) => c.reason), ['end'])
})
test('works in a noisy room', () => assert.equal(run(room(1.5, 600), talk(3), room(0.7, 600), talk(2), room(0.8, 600)).length, 2))
