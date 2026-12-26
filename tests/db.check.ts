// The daily limit, against the real database: node --env-file=.env --test tests/db.check.ts
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { db } from '../lib/db.ts'
import { meterFor } from '../lib/limits.ts'

process.env.DAILY_READER_PAISE = '5'
test('ten calls at once cannot spend more than the limit, and failed calls cost nothing', async () => {
  const reader = `test-${crypto.randomUUID()}`, meter = meterFor(reader)
  try {
    await Promise.allSettled([1, 2, 3].map(() => meter('test', 5, async () => { throw new Error('down') })))
    let ran = 0
    const all = await Promise.allSettled(Array.from({ length: 10 }, () => meter('test', 1, async () => { ran++ })))
    assert.equal(ran, 5)
    assert.equal(all.filter((r) => r.status === 'rejected' && r.reason.code === 'limit').length, 5)
  } finally { await db()`delete from usage where reader_id = ${reader}` }
})
