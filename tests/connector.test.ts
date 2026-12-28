import assert from 'node:assert/strict'
import test from 'node:test'
import { answer, checkReading, clubStatus, findPage, openPage, pagesWanted, TOOLS } from '../lib/connector.ts'
import { LANGS } from '../lib/languages.ts'

const SITE = 'https://example.test'
const ask = (method: string, params?: object) => answer({ jsonrpc: '2.0', id: 1, method, params }, SITE) as Promise<any>
const page = 'हामिद ने चिमटा उठाया और दुकानदार से पूछा यह कितने का है'

test('an agent can say hello, list the tools and call one', async () => {
  assert.equal((await ask('initialize', { protocolVersion: '2025-06-18' })).result.protocolVersion, '2025-06-18')
  assert.equal((await ask('initialize', { protocolVersion: '1999-01-01' })).result.protocolVersion, '2025-11-25')
  assert.deepEqual((await ask('tools/list')).result.tools.map((t: any) => t.name), ['find_page', 'check_reading', 'open_page', 'club_status', 'pages_wanted'])
  const r = (await ask('tools/call', { name: 'check_reading', arguments: { language: 'hi-IN', page, heard: page } })).result
  assert.deepEqual(JSON.parse(r.content[0].text), r.structuredContent)
})
test('left out, changed and added words are told apart', () => {
  const r = checkReading({ language: 'hi-IN', page, heard: 'हामिद ने खिलौना उठाया और से पूछा यह तो कितने का है' })
  assert.deepEqual([r.left_out, r.changed, r.added], [['दुकानदार'], [{ page: 'चिमटा', heard: 'खिलौना' }], ['तो']])
  assert.equal(r.words_that_match, 10)
})
test('a word left out at either end is found', () => {
  assert.deepEqual(checkReading({ language: 'hi-IN', page, heard: page.split(' ').slice(1, -1).join(' ') }).left_out, ['हामिद', 'है'])
})
test('every language has a page to read', () => {
  for (const language of LANGS) {
    const p = findPage({ language }, SITE)
    assert.ok(p.first_sentence && p.book && p.author, language)
    assert.equal(p.read_it_here, `${SITE}/?in=${language}`)
  }
})
test('a finished page is found by the id in its link, and comes back on days 1, 3 and 9', async () => {
  const asked: string[] = []
  const find = async (id: string) => { asked.push(id); return { title: 'ईदगाह', book_title: 'ईदगाह', author: 'प्रेमचंद', language: 'hi-IN' as const, timeline: [{ id: '1', text: 'आज ईद है।', start: 0, end: 1, repaired: false, paragraph: 0 }], words: [], created_at: '2026-12-28T04:00:00Z' } }
  const p = await openPage({ link: 'https://elsewhere.test/listen/sample-idgah-hindi?x=1' }, SITE, find)
  assert.deepEqual(asked, ['sample-idgah-hindi'])
  assert.deepEqual([p.text, p.say_back_on, p.listen_here], ['आज ईद है।', ['2026-12-29', '2026-12-31', '2027-01-06', '2027-01-24'], `${SITE}/listen/sample-idgah-hindi`])
  await assert.rejects(openPage({ link: 'https://elsewhere.test/' }, SITE, find), /No published page/)
})
test('a club is found by its link, the invitation in it is never used, and no member is named', async () => {
  const asked: string[] = [], slot = (n: number, state: string) => ({ n, state, by: 'Asha' })
  const find = async (id: string) => { asked.push(id); return { name: 'Evening club', title: 'ईदगाह', author: 'प्रेमचंद', language: 'hi-IN', example: false, ended: false, finished: 1, minutes: 2, points: null, pages: [slot(1, 'finished'), slot(2, 'claimed'), slot(3, 'free')] } as never }
  const c = await clubStatus({ link: 'https://elsewhere.test/club/abcdefghijkl?join=secretsecret' }, SITE, find)
  assert.deepEqual(asked, ['abcdefghijkl'])
  assert.deepEqual([c.pages_finished, c.pages_in_book, c.pages_without_a_reader, c.open_here], [1, 3, [3], `${SITE}/club/abcdefghijkl`])
  assert.ok(!/Asha|secret/.test(JSON.stringify(c)))
  await assert.rejects(clubStatus({ link: 'https://elsewhere.test/club/abcdefghijkl' }, SITE, async () => null), /No club/)
})
test('only requests that are still open are listed, in the language asked for', async () => {
  const r = (title: string, language: string, state: string) => ({ title, author: '', language, detail: '', state }) as never
  const out = await pagesWanted({ language: 'mr-IN' }, SITE, async () => [r('एक', 'mr-IN', 'free'), r('दोन', 'mr-IN', 'claimed'), r('एक', 'hi-IN', 'free')])
  assert.deepEqual([out.waiting, out.requests], [1, [{ title: 'एक', author: '', detail: '' }]])
})
test('wrong input is refused in words, and unknown things by code', async () => {
  const call = async (args: object, name = 'check_reading') => (await ask('tools/call', { name, arguments: args }))
  assert.equal((await call({ language: 'xx', page, heard: page })).result.isError, true)
  assert.equal((await call({ language: 'hi-IN', page: 'क '.repeat(1500), heard: page })).result.isError, true)
  assert.match((await call({ language: 'hi-IN', page, heard: 'कल बारिश होगी मौसम विभाग ने बताया' })).result.content[0].text, /does not follow/)
  assert.equal((await call({}, 'constructor')).error.code, -32602)
  assert.equal((await ask('resources/list')).error.code, -32601)
  assert.equal((await answer([], SITE) as any).error.code, -32600)
  assert.equal(await answer({ jsonrpc: '2.0', method: 'notifications/initialized' }, SITE), null)
  assert.equal(TOOLS.every((t) => t.annotations.readOnlyHint), true)
})
