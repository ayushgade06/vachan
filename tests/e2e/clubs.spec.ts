import { createHash } from 'node:crypto'
import { expect, test, type Browser, type Page } from '@playwright/test'
import { db } from '../../lib/db.ts'
import { axe, faults, narrow, publishFree } from './helpers.ts'

test.skip(!!process.env.BASE_URL, 'These write to the test database.')
const visitor = async (browser: Browser) => (await browser.newContext()).newPage()
const row = (page: Page, n: number) => page.getByRole('region', { name: 'Pages' }).getByRole('listitem').filter({ hasText: `Page ${n}` })

/** Only the hash of a code is stored. On the test database there is time to try all million of them. */
async function codeFor(email: string) {
  let hash = ''
  await expect.poll(async () => (hash = (await db()`select value from neon_auth.verification where identifier = ${`sign-in-otp-${email}`} order by "createdAt" desc limit 1`)[0]?.value.split(':')[0] ?? '')).not.toBe('')
  for (let i = 0; i < 1e6; i++) { const code = String(i).padStart(6, '0'); if (createHash('sha256').update(code).digest('base64url') === hash) return code }
  throw new Error('The code is stored in another way now.')
}
async function startClub(page: Page, name: string) {
  await page.goto('/')
  await page.getByRole('link', { name: 'Read with a club' }).click()
  await expect(page.getByRole('heading', { name: 'Read a book together' })).toBeVisible()
  await axe(page); await narrow(page)
  await page.getByLabel('Name of the club').fill(`Test club of ${name}`)
  await page.getByLabel('Your name').fill(name)
  await page.getByRole('button', { name: 'Start a club' }).click()
  await page.waitForURL(/\/club\/(?!new)/)
  return page.getByLabel('Invitation link').inputValue()
}

test('two people make one book, and a stranger can change nothing', async ({ page, browser }) => {
  test.setTimeout(180_000)
  const errors = faults(page), friend = await visitor(browser), stranger = await visitor(browser)
  await page.route('**/api/listen/**', (r) => r.fulfill({ status: 404, body: '' })) // pages published for free have no sound
  const invite = await startClub(page, 'Asha'), club = new URL(invite).pathname, id = club.split('/').at(-1)!
  expect(invite).toContain('?join=')
  await axe(page); await narrow(page)

  await friend.goto(invite)
  await friend.getByLabel('Your name').fill('Ravi')
  await friend.getByRole('button', { name: 'Join the club' }).click()
  await expect(friend.getByRole('heading', { name: 'Members' })).toBeVisible()

  // Each takes a page. The one Asha has is not offered to Ravi.
  await page.getByRole('button', { name: 'I will read this: Page 1' }).click()
  await expect(row(page, 1)).toContainText('Kept for Asha')
  const slots = await db()`select p.id, p.position from club_pages p join clubs c on c.id = p.club_id where c.public_id = ${id} order by position`
  const take = await friend.request.post(`/api/clubs/${id}`, { data: { action: 'claim', page: slots[0].id } })
  expect(take.status()).toBe(409)
  await friend.reload()
  await expect(row(friend, 1)).toContainText('Kept for Asha')
  await expect(friend.getByRole('button', { name: 'I will read this: Page 1' })).toHaveCount(0)
  await friend.getByRole('button', { name: 'I will read this: Page 2' }).click()
  await expect(row(friend, 2)).toContainText('Kept for Ravi')

  // Reading opens the normal page. A page that was begun is gone on with, not begun twice.
  await page.getByRole('button', { name: 'Read it now: Page 1' }).click()
  await page.waitForURL(/\/read\//)
  const first = page.url().split('/').at(-1)!
  await expect(page.locator('.sheet')).toContainText('रमजान के पूरे तीस रोजों')
  await page.goto(club)
  await page.getByRole('button', { name: 'Continue: Page 1' }).click()
  await page.waitForURL(`**/read/${first}`)
  await friend.getByRole('button', { name: 'Read it now: Page 2' }).click()
  await friend.waitForURL(/\/read\//)
  await publishFree(first, 'Asha')
  await publishFree(friend.url().split('/').at(-1)!, 'Ravi')

  // One book, in order, with both names, and the pages nobody has read are named.
  await page.goto(club)
  await expect(page.getByText('2 of 5 pages finished.')).toBeVisible()
  await expect(row(page, 2)).toContainText('Read by Ravi')
  await page.getByRole('link', { name: 'Listen to the book' }).click()
  await expect(page.getByText('Read by Asha')).toBeVisible()
  await expect(page.getByText('Page 3 has not been read yet.')).toBeVisible()
  await axe(page)
  await page.getByRole('button', { name: /^Page 2/ }).click()
  await expect(page.getByText('Read by Ravi')).toBeVisible()

  // The talk about page 1: open to its reader, closed to Ravi until he has heard it, on the server too.
  const talk = `/api/club-pages/${slots[0].id}`
  expect((await page.request.post(talk, { data: { action: 'say', text: 'What a morning!' } })).status()).toBe(200)
  await friend.goto(club)
  await friend.getByRole('button', { name: 'Talk about it: Page 1' }).click()
  await expect(friend.getByText('This talk opens when you have finished the page')).toBeVisible()
  expect(await (await friend.request.get(talk)).json()).toEqual({ open: false })
  expect((await friend.request.post(talk, { data: { action: 'say', text: 'hello' } })).status()).toBe(403)
  expect((await friend.request.post(talk, { data: { action: 'heard' } })).status()).toBe(403)
  await friend.request.post(talk, { data: { action: 'start' } })
  expect((await friend.request.post(talk, { data: { action: 'heard' } })).status()).toBe(403) // a minute cannot pass in a second
  await db()`update heard set started_at = now() - interval '31 seconds' where club_page_id = ${slots[0].id}`
  expect((await friend.request.post(talk, { data: { action: 'heard' } })).status()).toBe(204)
  await friend.reload()
  await friend.getByRole('button', { name: 'Talk about it: Page 1' }).click()
  await expect(friend.getByText('What a morning!')).toBeVisible()

  // Other people's retellings come after your own.
  await db()`insert into recaps (page_id, audio_key, text, points) values (${first}, 'test/none.mp3', 'Eid has come to the village.', '[]')`
  await friend.reload()
  await friend.getByRole('button', { name: 'Talk about it: Page 1' }).click()
  await expect(friend.getByLabel('What happened on this page')).toBeVisible()
  await expect(friend.getByText('Eid has come to the village.')).toHaveCount(0)
  await friend.getByLabel('What happened on this page').fill('Everyone is getting ready to go out.')
  await friend.getByRole('button', { name: 'Send' }).first().click()
  await expect(friend.getByText('Eid has come to the village.')).toBeVisible()
  await axe(friend); await narrow(friend)

  // A stranger with the public link sees the book, but no names of people still reading, no invitation, no talk.
  await stranger.goto(club)
  await expect(stranger.getByText('To join this club, ask a member for the invitation link.')).toBeVisible()
  expect(await stranger.content()).not.toContain(invite.split('join=')[1])
  await expect(stranger.getByRole('button', { name: /Talk about it|I will read this/ })).toHaveCount(0)
  expect((await stranger.request.get(talk)).status()).toBe(403)
  for (const body of [{ action: 'join', invite: 'wrong', myName: 'Mallory' }, { action: 'claim', page: slots[2].id, myName: 'Mallory' }, { action: 'end' }, { action: 'rename', name: 'Mine now' }, { action: 'release', page: slots[0].id }])
    expect((await stranger.request.post(`/api/clubs/${id}`, { data: body })).status(), body.action).toBe(403)
  expect((await friend.request.post(`/api/clubs/${id}`, { data: { action: 'end' } })).status()).toBe(403) // a member is not the host

  // The host removes Ravi. His finished page stays in the book, and the old invitation no longer lets him in.
  await page.goto(club)
  await page.getByRole('button', { name: 'Remove from the club: Ravi' }).click()
  await expect(page.getByRole('button', { name: /Remove from the club/ })).toHaveCount(0)
  await expect(page.getByText('2 of 5 pages finished.')).toBeVisible()
  await friend.goto(invite)
  await expect(friend.getByText('You are no longer in this club.')).toBeVisible()
  expect((await friend.request.post(`/api/clubs/${id}`, { data: { action: 'join', invite: invite.split('join=')[1] } })).status()).toBe(403)
  expect((await friend.request.get(talk)).status()).toBe(403)
  // A new browser with the old link is not let in either. The host can take the page of someone who left out of the book.
  expect((await stranger.request.post(`/api/clubs/${id}`, { data: { action: 'join', invite: invite.split('join=')[1], myName: 'Ravi again' } })).status()).toBe(403)
  await page.getByRole('button', { name: 'Take out of the book: Page 2' }).click()
  await expect(page.getByText('1 of 5 pages finished.')).toBeVisible()

  // Ended: nothing more can be claimed, and the book still plays.
  await page.getByRole('button', { name: 'End the club' }).click()
  await page.getByRole('button', { name: 'End the club' }).click()
  await expect(page.getByText('This club has ended.')).toBeVisible()
  expect((await page.request.post(`/api/clubs/${id}`, { data: { action: 'claim', page: slots[2].id } })).status()).toBe(409)
  expect(errors).toEqual([])
})

test('a page is free again three days after it was claimed', async ({ page, browser }) => {
  const invite = await startClub(page, 'Meena'), club = new URL(invite).pathname, friend = await visitor(browser)
  await page.getByRole('button', { name: 'I will read this: Page 1' }).click()
  await expect(row(page, 1)).toContainText('Kept for Meena')
  await db()`update club_pages set claimed_at = now() - interval '73 hours' where claimed_by is not null and club_id = (select id from clubs where public_id = ${club.split('/').at(-1)!})`
  await friend.goto(invite)
  await friend.getByLabel('Your name').fill('Omar')
  await friend.getByRole('button', { name: 'Join the club' }).click()
  await friend.getByRole('button', { name: 'I will read this: Page 1' }).click()
  await expect(row(friend, 1)).toContainText('Kept for Omar')
})

test('the example club plays from page to page without a microphone or a name', async ({ page }) => {
  const errors = faults(page)
  await page.goto('/club/example-club-idgah')
  await expect(page.getByText('Example club, read by computer voices')).toBeVisible()
  await expect(page.getByText('5 of 5 pages finished.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'I will read this' })).toHaveCount(0)
  await axe(page); await narrow(page)
  await page.getByRole('link', { name: 'Listen to the book' }).click()
  await page.getByLabel('Spoken title and notices').uncheck()
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Pause', exact: true })).toBeVisible()
  await expect.poll(() => page.evaluate(() => Number.isFinite(document.querySelector('audio')!.duration))).toBe(true)
  // Close to the end of page 1, the book goes on to page 2 by itself.
  await page.evaluate(() => { const a = document.querySelector('audio')!; a.currentTime = a.duration - 0.6 })
  await expect(page.getByText('Page 2,')).toBeVisible({ timeout: 15_000 })
  await expect(page.getByRole('button', { name: 'Pause', exact: true })).toBeVisible()
  await axe(page); await narrow(page)
  expect(errors).toEqual([])
})

test('the same shelf appears on a second device after signing in, and leaving deletes it', async ({ page, browser }) => {
  test.setTimeout(150_000)
  const email = `delivered+${crypto.randomUUID().slice(0, 8)}@resend.dev`, phone = await visitor(browser)
  const signIn = async (p: Page) => {
    await p.goto('/account')
    await p.getByLabel('Your email address').fill(email)
    await p.getByRole('button', { name: 'Send the code' }).click()
    await expect(p.getByLabel('Code of six digits', { exact: true })).toBeVisible({ timeout: 20_000 })
    await p.getByLabel('Code of six digits', { exact: true }).fill(await codeFor(email))
    await p.getByRole('button', { name: 'Sign in' }).click()
  }
  const open = async (p: Page) => { await p.goto('/'); await p.getByRole('button', { name: 'Read this aloud' }).click(); await p.waitForURL(/\/read\//); return p.url() }
  await open(page)
  await page.goto('/account'); await axe(page); await narrow(page)
  await signIn(page)
  await page.waitForURL((u) => u.pathname === '/')
  await expect(page.locator('#shelf ~ ul li')).toHaveCount(1)

  // The phone has a page of its own. It is asked about, kept, and both devices then show two.
  const own = await open(phone)
  await signIn(phone)
  await expect(phone.getByText('Keep the pages on this device in your account?')).toBeVisible({ timeout: 15_000 })
  await axe(phone)
  await phone.getByRole('button', { name: 'Yes, keep them' }).click()
  await phone.waitForURL((u) => u.pathname === '/')
  await expect(phone.locator('#shelf ~ ul li')).toHaveCount(2)
  await page.reload()
  await expect(page.locator('#shelf ~ ul li')).toHaveCount(2)

  // Signing out leaves this browser with nothing.
  await phone.goto('/account')
  await phone.getByRole('button', { name: 'Sign out' }).click()
  await phone.waitForURL((u) => u.pathname === '/')
  await expect(phone.getByRole('heading', { name: 'Your pages' })).toHaveCount(0)
  expect((await phone.context().cookies()).filter((c) => /reader|auth/.test(c.name))).toEqual([])

  await page.goto('/account')
  await page.getByRole('button', { name: 'Delete everything about me' }).click()
  await page.getByRole('button', { name: 'Yes, delete everything' }).click()
  await page.waitForURL((u) => u.pathname === '/')
  await page.goto(own)
  await expect(page.getByRole('heading', { name: 'This page is not here' })).toBeVisible()
  expect(await db()`select 1 from neon_auth."user" where email = ${email}`).toEqual([])
})
