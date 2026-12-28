import assert from 'node:assert/strict'
import test from 'node:test'
import { due } from '../lib/due.ts'

const at = (days: number) => new Date(Date.UTC(2026, 11, 1) + days * 86_400_000)
test('a page comes back after about 1, 3 and 9 days, once more after about a month, and then no more', () => {
  const asked: number[] = []
  let told = 0
  for (let day = 1; day <= 200; day++) if (due(at(0), at(told), 1, at(day))) { asked.push(day); told = day }
  assert.deepEqual(asked, [1, 3, 9, 27])
})
test('a page said back a moment ago is not asked for again', () => {
  assert.equal(due(at(0), at(0), 1, at(0.3)), false)
  assert.equal(due(at(0), at(0), 1, at(0.9)), true)
})
test('a page of which less than half was remembered comes back the next day', () => {
  assert.equal(due(at(0), at(9), 0.4, at(10)), true)
  assert.equal(due(at(0), at(9), 0.5, at(10)), false)
  assert.equal(due(at(0), at(40), 0.4, at(41)), true) // also after a month
})
