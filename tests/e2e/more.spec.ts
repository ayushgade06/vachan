import { expect, test, type Browser, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { db } from '../../lib/db.ts'
import { axe, faults, narrow, publishFree } from './helpers.ts'

test.skip(!!process.env.BASE_URL, 'These write to the test database.')
const visitor = async (browser: Browser) => (await browser.newContext()).newPage()
async function club(page: Page, name: string, more: object = {}) {
  const { id } = await (await page.request.post('/api/clubs', { data: { name: `Test club of ${name}`, book: 'hi1', myName: name, ...more } })).json()
  const act = (action: string, data: object = {}, by = page) => by.request.post(`/api/clubs/${id}`, { data: { action, ...data } })
  return { id: id as string, act, view: async (by = page) => (await by.request.get(`/api/clubs/${id}`)).json() }
}
/** Claims a page of the club, opens it and publishes it without a voice. */
async function readPage(page: Page, c: Awaited<ReturnType<typeof club>>, n: number, name: string) {
  const slot = (await c.view(page)).pages[n - 1].id
  expect((await c.act('claim', { page: slot }, page)).status()).toBe(200)
  const { pageId } = await (await page.request.post('/api/pages', { data: { clubPage: slot } })).json()
  await publishFree(pageId, name)
  return pageId as string
}

test('a club joins the fortnight, votes, and sets a day to meet', async ({ page, browser }) => {
  test.setTimeout(120_000)
  const errors = faults(page), friend = await visitor(browser), c = await club(page, 'Asha')
  const { invite } = await c.view()
  await friend.request.post(`/api/clubs/${c.id}`, { data: { action: 'join', invite, myName: 'Ravi' } })
  const first = await readPage(page, c, 1, 'Asha')
  await db()`update pages set insights = ${JSON.stringify({ title: '', points: [{ point: 'x', quote: 'रमजान के पूरे तीस' }], why: { question: 'गाँव में हलचल क्यों है?', quote: 'x' } })}::jsonb where id = ${first}`
  await db()`insert into tellings (page_id, points) values (${first}, '[true, false]')`

  // Not in the table until the host ticks the box. A member cannot.
  await page.goto('/fortnight')
  await expect(page.getByText('Running now')).toBeVisible()
  await expect(page.locator(`a[href="/club/${c.id}"]`)).toHaveCount(0)
  expect((await c.act('contest', { contest: true }, friend)).status()).toBe(403)
  await page.goto(`/club/${c.id}`)
  await page.getByLabel('Take part in the New Year reading fortnight').click()
  await expect(page.getByText('Points: 2')).toBeVisible()
  await page.goto('/fortnight')
  const row = page.getByRole('listitem').filter({ has: page.locator(`a[href="/club/${c.id}"]`) })
  await expect(row).toContainText('Pages finished: 1. Told back: 1.')
  await expect(page.getByText('Asha', { exact: true })).toHaveCount(0) // the club, never a person
  await axe(page); await narrow(page)

  // Two members vote. A finished page is not a choice, and a vote can move.
  await page.goto(`/club/${c.id}`)
  await expect(page.getByRole('heading', { name: 'What to read next' })).toBeVisible()
  await page.getByRole('button', { name: 'Vote: Page 2' }).click()
  await expect(page.getByRole('button', { name: 'Your vote: Page 2' })).toBeVisible()
  const { pages } = await c.view()
  expect((await c.act('vote', { choice: pages[0].id }, friend)).status()).toBe(409)
  expect((await c.act('vote', { choice: pages[1].id }, friend)).status()).toBe(200)
  await page.reload()
  await expect(page.getByText('Votes: 2')).toBeVisible()
  await page.getByRole('button', { name: 'Vote: Page 3' }).click()
  await expect(page.getByText('Votes: 2')).toHaveCount(0)

  // The day to meet, with questions from the stored points, and a calendar file.
  expect((await c.act('meet', { at: '2020-01-01T10:00' })).status()).toBe(400)
  expect((await c.act('meet', { at: '2027-01-02T19:30' }, friend)).status()).toBe(403)
  const soon = new Date(Date.now() + 5 * 86_400_000).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
  await page.getByLabel('Day and time, in India').fill(`${soon}T19:30`)
  await page.getByRole('button', { name: 'Set the date' }).click()
  await expect(page.getByText('गाँव में हलचल क्यों है?')).toBeVisible()
  await expect(page.getByText('रमजान के पूरे तीस', { exact: true })).toBeVisible()
  await expect(page.getByText(/7:30/)).toBeVisible()
  const file = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Add to calendar' }).click()
  expect(readFileSync(await (await file).path(), 'utf8')).toContain(`DTSTART:${soon.replaceAll('-', '')}T140000Z`)
  await axe(page); await narrow(page)
  const outside = await c.view(await visitor(browser))
  expect([outside.meets, outside.questions, outside.next]).toEqual([null, [], null])
  expect(errors).toEqual([])
})

test('in a class only the teacher sees who finished which page', async ({ page, browser }) => {
  const errors = faults(page), one = await visitor(browser), two = await visitor(browser), stranger = await visitor(browser)
  await page.goto('/club/new')
  await page.getByLabel('This club is a school class').check()
  await expect(page.getByText('Do not use the real names of children.')).toBeVisible()
  await axe(page)
  await page.getByLabel('Name of the club').fill('Test class')
  await page.getByLabel('Your name').fill('Teacher')
  await page.getByRole('button', { name: 'Start a club' }).click()
  await page.waitForURL(/\/club\/(?!new)/)
  const id = page.url().split('/').at(-1)!, code = (await page.locator('.code').innerText()).trim()
  expect(code).toMatch(/^[A-Z2-9]{10}$/)
  for (const [p, name] of [[one, 'Tiger'], [two, 'Lotus']] as const) {
    await p.goto('/class')
    await p.getByLabel('Class code').fill(code.toLowerCase())
    await p.getByRole('button', { name: 'Go on' }).click()
    await p.getByLabel('Your name').fill(name)
    await expect(p.getByText('Do not use the real names of children.')).toBeVisible()
    await p.getByRole('button', { name: 'Join the club' }).click()
    await expect(p.getByText('The teacher sees which pages you finished')).toBeVisible()
  }
  const c = { id, act: (action: string, data: object = {}, by = page) => by.request.post(`/api/clubs/${id}`, { data: { action, ...data } }), view: async (by = page) => (await by.request.get(`/api/clubs/${id}`)).json() }
  await readPage(one, c, 1, 'Tiger')

  // The teacher: the name and the page, but no way to the recording. The other pupil: neither.
  const teacher = await c.view(), pupil = await c.view(two), outside = await c.view(stranger)
  expect([teacher.pages[0].state, teacher.pages[0].by, teacher.pages[0].publicId, teacher.pages[0].open]).toEqual(['finished', 'Tiger', null, false])
  expect([pupil.pages[0].by, pupil.pages[0].publicId, pupil.members.map((m: { name: string }) => m.name), pupil.next, pupil.questions]).toEqual([null, null, ['Lotus'], null, []])
  expect([outside.pages, outside.members, outside.invite]).toEqual([[], [], null])
  expect((await c.view(one)).pages[0].publicId).toBeTruthy()
  for (const [action, data] of [['contest', { contest: true }], ['list', { listed: true }], ['vote', {}], ['meet', {}]] as const) expect((await c.act(action, data)).status(), action).toBe(409)
  expect((await page.request.get(`/api/club-pages/${teacher.pages[0].id}`)).status()).toBe(409)
  await page.goto(`/club/${id}/listen`)
  await expect(page.getByText('Test page')).toHaveCount(0)
  await page.goto(`/club/${id}`)
  await expect(page.getByText('Read by Tiger')).toBeVisible()
  await axe(page); await narrow(page)

  // Neither a wrong code nor an ordinary invitation opens a class.
  await stranger.goto('/class?code=AAAAAAAAAA')
  await expect(stranger.getByText('No class has this code.')).toBeVisible()
  await axe(stranger)
  const agent = await (await page.request.post('/api/mcp', { data: { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'club_status', arguments: { link: `https://x.test/club/${id}` } } } })).json()
  expect(agent.result.isError).toBe(true)
  // When the teacher goes the class ends. No pupil takes their place, and Tiger keeps the page.
  expect((await c.act('leave')).status()).toBe(200)
  const after = await c.view(two)
  expect([after.host, after.ended, after.pages[0].by, after.members.length]).toEqual([false, true, null, 1])
  expect((await c.view(one)).pages[0].publicId).toBeTruthy()
  expect(errors).toEqual([])
})

test('the reading page shows a reader their own numbers and firsts', async ({ page }) => {
  const errors = faults(page)
  await page.goto('/me')
  await expect(page.getByText('This appears after your first finished page.')).toBeVisible()
  await expect(page.getByText('Not yet')).toHaveCount(6)
  await axe(page); await narrow(page)
  const { pageId } = await (await page.request.post('/api/pages', { data: { sampleId: 'hi1' } })).json()
  await db()`update sentences set reading = (select jsonb_agg('{"st":"ok"}'::jsonb) from generate_series(1, 8)) where page_id = ${pageId}`
  await publishFree(pageId, 'Asha')
  await page.reload()
  await expect(page.locator('.numbers div').filter({ hasText: 'Pages finished' })).toContainText('1')
  await expect(page.locator('.numbers div').filter({ hasText: 'Last page' })).toContainText('120') // 8 words in 4 seconds
  await expect(page.getByRole('listitem').filter({ hasText: 'First page finished' })).toContainText('Done')
  await expect(page.getByText('Not yet')).toHaveCount(5)
  await expect(page.getByRole('img', { name: /My reading in 20\d\d\. Pages: 1\./ })).toBeVisible()
  await axe(page); await narrow(page)
  expect(errors).toEqual([])
})

test('the reminder takes only the address of a browser’s push service, and the job needs its secret', async ({ page }) => {
  const keys = { p256dh: Buffer.alloc(65, 4).toString('base64url'), auth: Buffer.alloc(16, 1).toString('base64url') }, send = (endpoint: string, k: object = keys) => page.request.post('/api/reminders', { data: { endpoint, keys: k } })
  for (const bad of ['https://example.com/push', 'http://fcm.googleapis.com/fcm/send/x', 'https://127.0.0.1/']) expect((await send(bad)).status(), bad).toBe(400)
  expect((await send('https://fcm.googleapis.com/fcm/send/x', { p256dh: 'x', auth: 'y' })).status()).toBe(400)
  const own = `https://fcm.googleapis.com/fcm/send/test-${crypto.randomUUID()}`
  expect((await send(own)).status()).toBe(204)
  expect(await db()`select 1 from pushes where endpoint = ${own}`).toHaveLength(1)
  expect((await page.request.get('/api/cron/evening')).status()).toBe(401)
  expect((await page.request.delete('/api/reminders', { data: { endpoint: own } })).status()).toBe(204)
  expect(await db()`select 1 from pushes where endpoint = ${own}`).toHaveLength(0)
})
