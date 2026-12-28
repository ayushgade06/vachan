// The daily limit, against the real database: node --env-file=.env --env-file-if-exists=.env.test --test tests/db.check.ts
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { db } from '../lib/db.ts'
import { meterFor, spare } from '../lib/limits.ts'
import { findWords } from '../lib/notes.ts'
import { merge } from '../lib/people.ts'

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

test('a guest is joined to an account once, and where both have a row the account keeps its own', async () => {
  const sql = db(), guest = `test-${crypto.randomUUID()}`, account = `test-${crypto.randomUUID()}`, other = `test-${crypto.randomUUID()}`
  const [club] = await sql`insert into clubs (public_id, invite, host, name, language, title) values (${guest}, ${account}, ${guest}, 'test', 'hi-IN', 'test') returning id`
  try {
    await sql`insert into pages (reader_id, language, rights_basis, status) values (${guest}, 'hi-IN', 'own-work', 'reading'), (${account}, 'hi-IN', 'own-work', 'reading'), (${other}, 'hi-IN', 'own-work', 'reading')`
    await sql`insert into people (reader_id, user_id, name) values (${guest}, null, 'Guest'), (${account}, ${account}, ''), (${other}, ${other}, 'Other')`
    await sql`insert into members (club_id, reader_id) values (${club.id}, ${guest}), (${club.id}, ${account})`
    await sql`insert into votes (club_id, reader_id, choice) values (${club.id}, ${guest}, 'a'), (${club.id}, ${account}, 'b')`
    await sql`insert into usage (reader_id, service, paise, state) values (${guest}, 'test', 0, 'settled')`
    await merge(guest, account)
    const count = async (t: string, r: string) => (await sql.query(`select count(*)::int as n from ${t} where reader_id = $1`, [r]))[0].n
    for (const t of ['pages', 'people', 'members', 'votes', 'usage']) assert.equal(await count(t, guest), 0, t)
    assert.deepEqual([await count('pages', account), await count('members', account), await count('votes', account), await count('usage', account)], [2, 1, 1, 1])
    assert.equal((await sql`select choice from votes where reader_id = ${account}`)[0].choice, 'b')
    assert.equal((await sql`select name from people where reader_id = ${account}`)[0].name, 'Guest')
    assert.equal((await sql`select host from clubs where id = ${club.id}`)[0].host, account)
    await assert.rejects(merge(other, account), /already belong/) // someone else's account is never swallowed
    assert.equal(await count('pages', other), 1)
  } finally {
    await sql`delete from clubs where id = ${club.id}`
    for (const t of ['pages', 'people', 'usage']) await sql.query(`delete from ${t} where reader_id = any($1)`, [[guest, account, other]])
  }
})
