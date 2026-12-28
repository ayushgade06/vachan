import assert from 'node:assert/strict'
import test from 'node:test'
import { streak } from '../lib/streak.ts'

const now = new Date('2026-12-28T10:00:00+05:30')
const days = (...d: number[]) => d.map((n) => `2026-12-${String(n).padStart(2, '0')}`)
test('days in a row are counted back from today, and a day that is not over costs nothing', () => {
  assert.deepEqual(streak([], now), { row: 0, total: 0, rested: 0, today: false })
  assert.deepEqual(streak(days(28), now), { row: 1, total: 1, rested: 0, today: true })
  assert.deepEqual(streak(days(26, 27), now), { row: 2, total: 2, rested: 0, today: false })
})
test('two rest days a month are used by themselves, and the third ends the row', () => {
  assert.deepEqual(streak(days(28, 27, 25, 23, 22), now), { row: 5, total: 5, rested: 2, today: true })
  assert.deepEqual(streak(days(28, 26, 24, 22), now), { row: 3, total: 4, rested: 2, today: true })
  assert.equal(streak(days(28, 24), now).row, 1) // three days between
  assert.deepEqual(streak(days(24), now), { row: 0, total: 1, rested: 0, today: false })
})
test('each month has its own rest days', () => {
  const jan = new Date('2027-01-03T10:00:00+05:30')
  assert.deepEqual(streak(['2027-01-03', '2026-12-30', '2026-12-29'], jan), { row: 3, total: 3, rested: 2, today: true }) // 1 and 2 January, 31 December
})
test('the day changes at midnight in India', () => {
  assert.equal(streak(days(29), new Date('2026-12-29T18:00:00Z')).today, true) // 11:30 PM on the 29th
  assert.equal(streak(days(29), new Date('2026-12-29T19:00:00Z')).today, false) // 12:30 AM on the 30th
})
