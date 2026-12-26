// The daily limit, against the real database: node --env-file=.env --test tests/db.check.ts
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { db } from '../lib/db.ts'
import { meterFor, spare } from '../lib/limits.ts'
import { findWords } from '../lib/notes.ts'

process.env.DAILY_READER_PAISE = '5'
process.env.DAILY_TOTAL_PAISE = '10000000' // whatever else was spent today must not decide these tests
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

test('an agent that fails leaves an empty list, is not asked again, and extras stop before the limit', async () => {
  const reader = `test-${crypto.randomUUID()}`, sql = db()
  const [page] = await sql`insert into pages (reader_id, language, rights_basis, status) values (${reader}, 'hi-IN', 'own-work', 'reading') returning *`
  try {
    let asked = 0
    const down = async () => { asked++; throw new Error('down') }
    for (let i = 0; i < 2; i++) await findWords(page as never, [], down as never)
    assert.equal(asked, 1)
    assert.deepEqual((await sql`select words from pages where id = ${page.id}`)[0].words, [])
    assert.equal(await spare(reader), true)
    const [{ spent }] = await sql`select coalesce(sum(paise), 0)::int as spent from usage where created_at > now() - interval '1 day'`
    process.env.DAILY_TOTAL_PAISE = String(spent * 3) // the whole site has used its third
    assert.equal(await spare(reader), false)
    process.env.DAILY_TOTAL_PAISE = '10000000'
    await meterFor(reader)('test', 3, async () => {})
    assert.equal(await spare(reader), false)
  } finally { await sql`delete from pages where id = ${page.id}`; await sql`delete from usage where reader_id = ${reader}` }
})
