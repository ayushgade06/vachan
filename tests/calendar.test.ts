import assert from 'node:assert/strict'
import test from 'node:test'
import { calendar, returns } from '../lib/calendar.ts'
import { due } from '../lib/due.ts'

const at = (s: string) => new Date(`${s}+05:30`)
const day = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
test('a page read in the evening comes back after 1, 3 and 9 days', () => {
  const read = at('2026-12-28T20:00:00')
  assert.deepEqual(returns(read, read).map(day), ['2026-12-29', '2026-12-31', '2027-01-06'])
})
test('the app agrees that the page is due when the reminder rings, at any hour of reading', () => {
  for (let h = 0; h < 24; h++) for (const later of [0, 1, 3]) {
    const read = at(`2026-12-28T${String(h).padStart(2, '0')}:30:00`), told = new Date(+read + later * 86_400_000)
    let last = told
    for (const d of returns(read, told)) { assert.ok(due(read, last, 1, d), `read at ${h}:30, told ${day(last)}, rings ${d.toISOString()}`); last = d }
  }
})
test('the file folds long lines at 75 bytes and escapes commas', () => {
  const file = calendar([at('2026-12-29T20:00:00')], 'याद करने का समय, यह पन्ना फिर सुनाएं: ईदगाह, पहला पन्ना', 'https://example.test/read/1/recall')
  assert.ok(file.split('\r\n').every((l) => Buffer.byteLength(l) <= 75))
  const whole = file.replaceAll('\r\n ', '')
  assert.match(whole, /SUMMARY:याद करने का समय\\, यह पन्ना/)
  assert.match(whole, /DTSTART:20261229T143000Z/)
})
test('a page known for a month rings no more, and a plan rings every day until its last', () => {
  assert.deepEqual(returns(at('2026-12-01T20:00:00'), at('2026-12-29T20:00:00')), [])
  assert.deepEqual(returns(at('2026-12-01T20:00:00'), at('2026-12-29T20:00:00'), 0.2).map(day), ['2026-12-30'])
  assert.match(calendar([at('2026-12-29T20:30:00')], 'x', 'https://example.test', at('2027-01-31T20:30:00')), /RRULE:FREQ=DAILY;UNTIL=20270131T150000Z/)
})
