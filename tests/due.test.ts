import assert from 'node:assert/strict'
import test from 'node:test'
import { due } from '../lib/due.ts'

const at = (days: number) => new Date(Date.UTC(2026, 11, 1) + days * 86_400_000)
test('a page comes back after about 1, 3 and 9 days', () => {
  const asked: number[] = []
  let told = 0
  for (let day = 1; day <= 30; day++) if (due(at(0), at(told), at(day))) { asked.push(day); told = day }
  assert.deepEqual(asked, [1, 3, 9, 27])
})
test('a page said back a moment ago is not asked for again', () => {
  assert.equal(due(at(0), at(0), at(0.3)), false)
  assert.equal(due(at(0), at(0), at(0.9)), true)
})
