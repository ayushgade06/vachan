import assert from 'node:assert/strict'
import test from 'node:test'
import { streak } from '../lib/streak.ts'

const now = new Date('2026-12-28T10:00:00+05:30')
test('days in a row are counted back from today or yesterday', () => {
  assert.equal(streak([], now), 0)
  assert.equal(streak(['2026-12-28'], now), 1)
  assert.equal(streak(['2026-12-27', '2026-12-26', '2026-12-24'], now), 2) // not read yet today: still alive
  assert.equal(streak(['2026-12-26', '2026-12-25'], now), 0)
})
test('the day changes at midnight in India', () => {
  assert.equal(streak(['2026-12-28'], new Date('2026-12-29T18:00:00Z')), 1) // 11:30 PM on the 29th
  assert.equal(streak(['2026-12-28'], new Date('2026-12-29T19:00:00Z')), 0) // 12:30 AM on the 30th
})
