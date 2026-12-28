import assert from 'node:assert/strict'
import test from 'node:test'
import { heardAll, HOLD, stateOf, talkOpen } from '../lib/clubs.ts'
import { cleanName } from '../lib/people.ts'

const now = Date.UTC(2026, 11, 28), ago = (ms: number) => new Date(now - ms)
const slot = { claimed_by: 'a', claimed_at: ago(1000), page_id: null, public_id: null }
test('a claim holds a page for three days, and a finished page for good', () => {
  assert.equal(stateOf({ ...slot, claimed_by: null, claimed_at: null }, now), 'free')
  assert.equal(stateOf(slot, now), 'claimed')
  assert.equal(stateOf({ ...slot, page_id: 'p' }, now), 'reading')
  assert.equal(stateOf({ ...slot, claimed_at: ago(HOLD - 1) }, now), 'claimed')
  assert.equal(stateOf({ ...slot, claimed_at: ago(HOLD) }, now), 'free')
  assert.equal(stateOf({ ...slot, page_id: 'p', claimed_at: ago(HOLD) }, now), 'free') // begun, then left
  assert.equal(stateOf({ claimed_by: null, claimed_at: null, page_id: 'p', public_id: 'x' }, now), 'finished') // its reader has left the club
})
test('the talk opens only to a member who has read or heard a finished page', () => {
  const all = { member: true, finished: true, mine: false, heard: true }
  assert.equal(talkOpen(all), true)
  assert.equal(talkOpen({ ...all, heard: false, mine: true }), true)
  for (const missing of [{ member: false }, { finished: false }, { heard: false }]) assert.equal(talkOpen({ ...all, ...missing }), false)
})
test('a page cannot be heard faster than it plays', () => {
  assert.equal(heardAll(ago(0), 60, new Date(now)), false)
  assert.equal(heardAll(ago(28_000), 60, new Date(now)), false)
  assert.equal(heardAll(ago(30_000), 60, new Date(now)), true)
})
test('a name is 2 to 40 characters, without line breaks or control characters', () => {
  assert.equal(cleanName('  Asha \n Rao '), 'Asha Rao')
  assert.equal(cleanName('अमीना'), 'अमीना')
  for (const bad of ['', 'A', 'x'.repeat(41), null, 7]) assert.equal(cleanName(bad), null)
})
