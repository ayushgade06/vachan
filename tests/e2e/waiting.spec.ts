import { expect, test, type Browser, type Page } from '@playwright/test'
import { db } from '../../lib/db.ts'
import samples from '../../lib/samples.json' with { type: 'json' }
import { axe, faults, narrow, signedIn, publishFree } from './helpers.ts'

test.skip(!!process.env.BASE_URL, 'These write to the test database.')
const visitor = async (browser: Browser) => (await browser.newContext()).newPage()
/** A page made and published by this visitor, with sentences to listen to. */
async function given(page: Page, reader: string, listed = false) {
  const { pageId } = await (await page.request.post('/api/pages', { data: { sampleId: 'hi1' } })).json()
  const publicId = await publishFree(pageId, reader, listed)
  return { pageId: pageId as string, publicId }
}

test('a wish goes from asked to claimed to read to thanked', async ({ page: listener, browser }) => {
  test.setTimeout(150_000)
  const errors = faults(listener), reader = await visitor(browser), third = await visitor(browser), title = `गोदान ${Date.now()}`
  await listener.goto('/requests')
  await axe(listener); await narrow(listener)
  await listener.getByLabel('Title of the book').fill(title)
  await listener.getByLabel('Which page or part?').fill('First page')
  await listener.getByRole('button', { name: 'Ask for it' }).click()
  await expect(listener.getByText('Your wish is on the list.')).toBeVisible()
  const [{ id }] = await db()`select id from requests where title = ${title}`
  expect((await listener.request.post(`/api/requests/${id}`, { data: { action: 'claim', myName: 'Me' } })).status()).toBe(409) // not your own

  await reader.goto('/requests')
  await reader.getByRole('button', { name: `I will read this: ${title}` }).click()
  await reader.getByLabel('Your name').fill('Kiran')
  await reader.getByRole('button', { name: 'I will read this', exact: true }).last().click()
  await reader.getByRole('button', { name: `Read it now: ${title}` }).click()
  await expect(reader.getByLabel('Book title (optional)')).toHaveValue(title)
  await axe(reader)
  await reader.getByRole('button', { name: 'Type or paste the text instead' }).click()
  await reader.getByLabel('Text of the page').fill('होरीराम ने दोनों बैलों को सानी-पानी दे कर अपनी स्त्री धनिया से कहा।')
  await reader.getByLabel('The author died more than 60 years ago').check()
  await reader.getByRole('button', { name: 'Add this page' }).click()
  await reader.waitForURL(/\/read\//)
  const pageId = reader.url().split('/').at(-1)!

  // Somebody else can neither take it, take it away, nor use the claim.
  expect((await third.request.post(`/api/requests/${id}`, { data: { action: 'claim', myName: 'Third' } })).status()).toBe(409)
  await third.request.post(`/api/requests/${id}`, { data: { action: 'remove' } }); await third.request.post(`/api/requests/${id}`, { data: { action: 'release' } })
  expect((await third.request.post('/api/pages', { data: { request: id, language: 'hi-IN', rightsBasis: 'own-work', text: 'क ख ग।' } })).status()).toBe(409)
  await third.goto('/requests')
  await expect(third.getByRole('listitem').filter({ hasText: title })).toContainText('Being read')

  const publicId = await publishFree(pageId, 'Kiran')
  expect((await (await third.request.get('/api/requests')).text())).not.toContain(publicId) // the link is for the person who asked
  await listener.goto('/')
  await expect(listener.getByText('Someone has read what you asked for:')).toBeVisible()
  await axe(listener)
  await listener.goto('/requests')
  await expect(listener.getByRole('link', { name: 'Listen to it' })).toHaveAttribute('href', `/listen/${publicId}`)

  // The thank-you is an ordinary listener's note. Its real way is in app.spec.ts.
  await db()`insert into notes (publication_id, audio_key, text, language) select id, 'test/none.mp3', 'धन्यवाद', 'hi-IN' from publications where public_id = ${publicId}`
  await reader.goto('/')
  await expect(reader.getByText('Me asked for this page.')).toBeVisible()
  await expect(reader.getByRole('button', { name: 'Hear the newest note' })).toBeVisible()
  await expect(reader.getByText('Pages you gave: 1.')).toBeVisible()
  await axe(reader); await narrow(reader)
  expect(errors).toEqual([])
})

test('only what a reader has ticked is in the library, and two reports take it out', async ({ page, browser }) => {
  const other = await visitor(browser), third = await visitor(browser)
  const secret = await given(page, 'Hidden Reader'), open = await given(page, 'Open Reader', true)
  await other.goto('/library')
  await axe(other); await narrow(other)
  const html = await other.content()
  expect(html).toContain(open.publicId)
  expect(html).not.toContain(secret.publicId)
  expect(html).not.toContain('Hidden Reader')
  await expect(other.getByRole('listitem').filter({ hasText: 'Read by a computer voice' }).first()).toBeVisible()
  // The reader opens the other page later, from its own screen, and takes it out again.
  await page.goto(`/read/${secret.pageId}/publish`)
  await axe(page); await narrow(page)
  await page.getByLabel('Anyone may find this page in the library').check()
  await expect.poll(async () => (await (await other.request.get('/library')).text()).includes(secret.publicId)).toBe(true)
  await page.getByLabel('Anyone may find this page in the library').uncheck()
  await expect.poll(async () => (await (await other.request.get('/library')).text()).includes(secret.publicId)).toBe(false)
  expect((await other.request.patch(`/api/pages/${secret.pageId}`, { data: { action: 'list', listed: true } })).status()).toBe(403)
  // Language and words narrow the list.
  expect(await (await other.request.get('/library?language=ta-IN')).text()).not.toContain(open.publicId)
  expect(await (await other.request.get('/library?title=100%25')).text()).not.toContain(open.publicId) // a percent sign is only a percent sign
  await other.getByRole('listitem').filter({ hasText: 'Open Reader' }).first().getByRole('button', { name: /^Report/ }).click()
  await expect(other.getByText('The report was sent.')).toBeVisible()
  await other.request.post('/api/reports', { data: { kind: 'page', target: open.publicId } }) // the same person counts once
  const report = (who: typeof third) => who.request.post('/api/reports', { data: { kind: 'page', target: open.publicId } })
  await signedIn(other); await report(other); await report(third); await report(await visitor(browser)) // new browsers are not new people
  expect(await (await other.request.get('/library')).text()).toContain(open.publicId)
  await signedIn(third); await report(await visitor(browser)); await report(third)
  expect(await (await other.request.get('/library')).text()).not.toContain(open.publicId)
})

test('a friend takes a turn, a second listener marks a sentence, and the reader settles it', async ({ page, browser }) => {
  test.setTimeout(150_000)
  await page.route('**/audio*', (r) => r.fulfill({ status: 404, body: '' }))
  const friend = await visitor(browser), mine = await given(page, 'Asha')
  await friend.route('**/audio*', (r) => r.fulfill({ status: 404, body: '' }))
  await friend.goto(`/turn/${mine.publicId}`)
  await expect(friend.getByText('Asha read this page aloud.')).toBeVisible()
  await axe(friend); await narrow(friend)
  await friend.getByRole('button', { name: 'Read the same page' }).click()
  await friend.waitForURL(/\/read\//)
  await expect(friend.locator('.sheet')).toContainText(samples[0].text.slice(0, 30))
  await publishFree(friend.url().split('/').at(-1)!, 'Ravi')

  // Marks: not by the reader, by anyone else with the link. The page says it was checked only when no mark is open.
  const ears = `/api/listen/${mine.publicId}/ears`
  expect((await page.request.post(ears, { data: {} })).status()).toBe(409)
  await friend.goto(`/listen/${mine.publicId}`)
  await friend.getByRole('button', { name: 'Next sentence' }).click()
  await friend.getByRole('button', { name: 'This sentence has a mistake' }).click()
  await expect(friend.getByText('Sentence 2 is marked. Thank you.')).toBeVisible()
  await axe(friend); await narrow(friend)
  expect((await friend.request.post(ears, { data: {} })).status()).toBe(204)
  expect((await friend.request.post(ears, { data: { sentence: 99 } })).status()).toBe(400)
  await friend.reload()
  await expect(friend.getByText('Checked by a second listener')).toHaveCount(0)

  await page.goto('/')
  await expect(page.getByText('sentences to check: 1')).toBeVisible()
  await page.goto(`/read/${mine.pageId}/publish`)
  await expect(page.getByText('You and Ravi have both read this page.')).toBeVisible()
  await axe(page)
  await page.getByRole('button', { name: 'It is right' }).click()
  await expect(page.getByRole('heading', { name: 'A listener heard something here' })).toHaveCount(0)
  await friend.reload()
  await expect(friend.getByText('Checked by a second listener')).toBeVisible()

  // Reading a marked sentence again opens the page for reading. The link goes on working.
  await friend.request.post(ears, { data: { sentence: 0 } })
  await page.reload()
  await page.getByRole('button', { name: 'Read the sentence again' }).click()
  await page.waitForURL(/\/read\/[0-9a-f-]+#/)
  await expect(page.locator('.card')).toContainText('Read the sentence again')
  expect((await friend.request.get(`/listen/${mine.publicId}`)).status()).toBe(200)

  // Heard: once for each visitor and day, never by the reader, and nothing about the visitor is kept.
  const heard = `/api/listen/${mine.publicId}/heard`
  for (const who of [friend, friend, page]) await who.request.post(heard)
  expect((await db()`select listens from publications where public_id = ${mine.publicId}`)[0].listens).toBe(1)
})
