import { readFileSync } from 'node:fs'
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { db } from '../../lib/db.ts'
import samples from '../../lib/samples.json' with { type: 'json' }
import { displayWords, splitSentences } from '../../lib/text.ts'
import { silence } from '../../lib/wav.ts'
import { narrow } from './helpers.ts'
import { fakeMic, reading, say } from './voice.ts'

const SAMPLE = '/listen/sample-idgah-hindi'
const lines = splitSentences(samples[0].text)

const faults = (page: Page) => {
  const list: string[] = []
  page.on('pageerror', (e) => list.push(e.message))
  page.on('console', (m) => { if (m.type() === 'error' && !/status of 4\d\d/.test(m.text())) list.push(m.text()) })
  return list
}
const axe = async (page: Page) => {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(' | ')}`)).toEqual([])
}
async function openPage(page: Page) {
  await page.goto('/')
  await page.getByRole('button', { name: 'Read this aloud' }).click()
  await page.waitForURL(/\/read\//)
}

test('a page goes from print to a talking book, with every slip found and settled', async ({ page }) => {
  test.setTimeout(240_000)
  const errors = faults(page)
  await fakeMic(page)
  await openPage(page)
  await axe(page)

  // Read the page with one word left out and one word changed.
  await say(page, await reading(lines.map((x, i) => (i === 1 ? displayWords(x).filter((_, k) => k !== 2).join(' ') : i === 4 ? x.replace('हलचल', 'शांति') : x)), 'hi-IN'))
  await page.getByRole('button', { name: 'Start reading' }).click()
  await expect(page.getByRole('button', { name: 'Stop', exact: true })).toBeVisible({ timeout: 15_000 }) // sound can start late on a busy machine
  // A first-time reader did not know what a red word wanted from them: say it while reading, and again after.
  await expect(page.getByText('You can fix the red marks after you stop.')).toBeVisible({ timeout: 40_000 })
  await expect(page.getByText('8 of 8 sentences read')).toBeVisible({ timeout: 80_000 })
  await expect(page.getByRole('button', { name: /^कितना This word was not heard/ })).toBeVisible()
  await expect(page.getByRole('button', { name: /^हलचल .*शांति/ })).toBeVisible()
  await expect(page.locator('.card')).toBeVisible() // the first mark opens once the reader has stopped
  await page.waitForTimeout(2600) // the ink has dried
  await axe(page)
  for (const width of [320, 360, 390, 412, 430, 768]) {
    await page.setViewportSize({ width, height: 844 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `sideways scrolling at ${width}`).toBeLessThanOrEqual(0)
  }
  await page.setViewportSize({ width: 1440, height: 900 })

  await page.locator('.card').getByRole('button', { name: 'Close' }).click()
  await expect(page.getByText('Tap a red mark to see what you can do.')).toBeVisible()
  await expect(page.getByRole('button', { name: /^Check \d+ red marks?$/ })).toBeVisible()

  // Publishing is refused while marks are open, even by typing the address.
  await page.goto(`${page.url()}/publish`)
  await expect(page).toHaveURL(/\/read\/[0-9a-f-]+$/)

  // Read one sentence again. The skipped word is no longer missing, and both versions can be heard.
  await page.getByRole('button', { name: /^कितना This word was not heard/ }).click()
  await say(page, await reading([lines[1]], 'hi-IN'))
  await page.getByRole('button', { name: 'Read the sentence again' }).click()
  await expect(page.getByRole('button', { name: 'Before' })).toBeVisible({ timeout: 25_000 })
  await expect(page.getByRole('button', { name: /^कितना This word was not heard/ })).toHaveCount(0)
  await page.getByRole('button', { name: 'Next mark' }).click()
  for (let left = await page.locator('.mk').count(); left > 0; left--) {
    await page.getByRole('button', { name: 'I read it right' }).click()
    await expect(page.locator('.mk')).toHaveCount(left - 1)
  }
  await expect(page.getByText('Every word matches the page.')).toBeVisible()

  await page.getByRole('link', { name: 'Publish without a recap' }).click()
  await expect(page.getByLabel('Title of this page')).not.toHaveValue('', { timeout: 20_000 })
  await axe(page)
  await page.getByRole('button', { name: 'Publish', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Someone can listen to it now.' })).toBeVisible({ timeout: 60_000 })
  await axe(page)
  // The picture shows the chosen line, so another line gives another picture.
  const picture = async () => { const d = page.waitForEvent('download'); await page.getByRole('button', { name: 'Save the picture' }).click(); return readFileSync(await (await d).path()) }
  const first = await picture()
  await page.getByLabel('Line on the picture').selectOption('3')
  await expect(page.getByRole('img', { name: lines[3] })).toBeVisible()
  await page.waitForTimeout(500)
  expect((await picture()).equals(first)).toBe(false)
  await page.getByRole('img', { name: lines[3] }).screenshot({ path: 'test-results/card.png' })
  const reader = page.url()
  await page.getByRole('link', { name: 'Listen as they will' }).click()
  await expect(page.getByText('Sentence 1 of 8')).toBeVisible()
  const link = page.url()

  // A muted microphone is told so, instead of sending a word that recognition made up.
  await say(page, silence(6, 24000))
  await page.getByRole('button', { name: 'Record a note' }).click()
  await page.waitForTimeout(1500)
  await page.getByRole('button', { name: 'Stop and send' }).click()
  await expect(page.getByText('Nothing was heard. Check your microphone and try again.')).toBeVisible()

  // A listener answers in Marathi. The reader sees it in Hindi, the language of the page.
  await page.getByLabel('Language you will speak').selectOption('mr-IN')
  await say(page, await reading(['तुमचं वाचन मला खूप आवडलं. पुढचं पान कधी वाचणार?'], 'mr-IN'))
  await page.getByRole('button', { name: 'Record a note' }).click()
  await page.waitForTimeout(7000)
  await page.getByRole('button', { name: 'Stop and send' }).click()
  await expect(page.getByText('Your note was sent.')).toBeVisible({ timeout: 25_000 })
  await page.goto(reader)
  await expect(page.locator('article .book')).toHaveAttribute('lang', 'hi')
  await expect(page.locator('article .hint')).toContainText('वाचन')

  // Tidy up: deleting the page also ends the public link.
  await page.goto('/')
  await page.getByRole('button', { name: /^Delete this page/ }).click()
  await page.getByRole('button', { name: 'Delete this page', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Your pages' })).toHaveCount(0)
  await page.goto(link)
  await expect(page.getByRole('heading', { name: 'This page is no longer shared.' })).toBeVisible()
  expect(errors).toEqual([])
})

test('the listener page works by keyboard alone', async ({ page }) => {
  const errors = faults(page)
  await page.goto(SAMPLE)
  await axe(page)
  const audio = () => page.evaluate(() => { const a = document.querySelector('audio')!; return { src: a.currentSrc, paused: a.paused, rate: a.playbackRate, time: a.currentTime } })
  await page.keyboard.press('Space')
  await expect(page.getByRole('button', { name: 'Pause', exact: true })).toBeVisible()
  expect((await audio()).src).toContain('part=title') // the title is spoken first
  await page.keyboard.press('ArrowRight') // straight to the page
  await expect.poll(async () => (await audio()).src).not.toContain('part=')
  await page.keyboard.press('ArrowRight')
  await expect(page.getByText('Sentence 2 of 8')).toBeVisible()
  await page.keyboard.press('ArrowUp')
  await expect(page.getByText('Speed 1.25').first()).toBeVisible()
  expect((await audio()).rate).toBe(1.25)
  await page.keyboard.press('Space')
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeVisible()
  // Coming back goes on from the same sentence.
  await page.reload()
  await expect(page.getByText('Sentence 2 of 8')).toBeVisible()
  // Shortcuts can be turned off, as WCAG 2.1.4 asks.
  await page.getByLabel('Single-key shortcuts').uncheck()
  await page.locator('body').press('ArrowRight')
  await expect(page.getByText('Sentence 2 of 8')).toBeVisible()
  // Every control can be reached with Tab, starting from the top.
  const names: string[] = []
  for (let i = 0; i < 24; i++) { await page.keyboard.press('Tab'); names.push(await page.evaluate(() => (document.activeElement as HTMLElement).innerText?.trim() || document.activeElement!.getAttribute('aria-label') || document.activeElement!.tagName)) }
  await expect(page.getByRole('button', { name: 'Record a note' })).toHaveCount(0) // nobody would hear a note on the sample
  for (const n of ['Play', 'Previous sentence', 'Next sentence', 'Slower', 'Faster', 'Hear the controls', 'Download the book']) expect(names.join('\n')).toContain(n)
  await page.getByLabel('Show the words').check()
  await expect(page.locator('.now')).toContainText('कितना मनोहर')
  await axe(page)
  expect(errors).toEqual([])
})

test('a listener asks the page helper out loud', async ({ page }) => {
  // Sarvam's side is played by the test, so this costs nothing. A real call is described in docs/testing.md.
  const errors = faults(page), sent: { type: string; audio_base64?: string; agent_variables?: { page_text: string }; event_id?: number }[] = []
  const tone = Buffer.from(Int16Array.from({ length: 8000 }, (_, i) => 6000 * Math.sin(i / 5)).buffer).toString('base64')
  await fakeMic(page)
  await page.route('**/talk', (r) => r.fulfill({ json: { url: 'wss://apps.sarvam.ai/test', start: { initial_language_name: 'Hindi', agent_variables: { page_text: 'ईद' } } } }))
  await page.routeWebSocket('wss://apps.sarvam.ai/test', (ws) => ws.onMessage((raw) => {
    const m = JSON.parse(String(raw)); sent.push(m)
    if (m.type !== 'client.action.interaction_start') return
    ws.send(JSON.stringify({ type: 'server.action.interaction_connected' }))
    ws.send(JSON.stringify({ type: 'server.system.ping', event_id: 7 }))
    ws.send(JSON.stringify({ type: 'server.media.audio_chunk', audio_base64: tone }))
  }))
  await page.goto(SAMPLE)
  await say(page, silence(0.5, 24000))
  await page.getByRole('button', { name: 'Ask a question' }).click()
  await expect(page.getByText('The helper is speaking. You can interrupt.')).toBeVisible()
  await expect(page.getByText('Listening. You can speak.')).toBeVisible()
  await axe(page)
  expect(sent[0].agent_variables!.page_text).toBe('ईद')
  expect(sent.some((m) => m.type === 'client.system.pong' && m.event_id === 7)).toBe(true)
  const piece = sent.find((m) => m.type === 'client.media.audio_chunk')!
  expect(Buffer.from(piece.audio_base64!, 'base64').length).toBe(640) // 20 ms at 16 kHz
  await page.getByRole('button', { name: 'End the call' }).click()
  await expect(page.getByText('The call has ended.')).toBeVisible()
  const count = sent.length
  await page.waitForTimeout(400)
  expect(sent.length).toBe(count) // the microphone is off
  // A helper that never answers, and a blocked microphone, both say so.
  await page.unrouteAll()
  await page.route('**/talk', (r) => r.fulfill({ status: 502, json: { error: { code: 'server', message: '', retryable: true } } }))
  await page.getByRole('button', { name: 'Ask a question' }).click()
  await expect(page.getByRole('button', { name: 'Ask a question' })).toBeEnabled()
  await expect(page.locator('section[aria-labelledby=ask-title] .problem')).not.toBeEmpty()
  await page.evaluate(() => { (window as unknown as { __deny: string }).__deny = 'NotAllowedError' })
  await page.getByRole('button', { name: 'Ask a question' }).click()
  await expect(page.getByText('The microphone is blocked.')).toBeVisible()
  expect(errors.filter((e) => !e.includes('502'))).toEqual([])
})

test('page two opens with the recap of page one', async ({ page }) => {
  await page.goto(SAMPLE)
  await page.getByRole('link', { name: 'Next page' }).click()
  await expect(page).toHaveURL(/sample-idgah-hindi-2/)
  await page.getByLabel('Spoken title and notices').uncheck()
  await page.getByLabel('Show the words').check()
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await expect(page.locator('.now')).toContainText('तीस रोजों के बाद ईद')
  await page.getByRole('button', { name: 'Skip to the page' }).click()
  await expect(page.locator('.now')).toContainText('किसी के जूते')
})

test('a blocked microphone says what to do', async ({ page }) => {
  await fakeMic(page)
  await openPage(page)
  await page.evaluate(() => { (window as unknown as { __deny: string }).__deny = 'NotAllowedError' })
  await page.getByRole('button', { name: 'Start reading' }).click()
  await expect(page.getByText('The microphone is blocked.')).toBeVisible()
  await page.evaluate(() => { (window as unknown as { __deny: string }).__deny = 'NotFoundError' })
  await page.getByRole('button', { name: 'Start reading' }).click()
  await expect(page.getByText('No microphone was found.')).toBeVisible()
})

test('a lost connection keeps the words and sends them later, once', async ({ page }) => {
  await fakeMic(page)
  await openPage(page)
  let cut = true
  const ids: string[] = []
  await page.route('**/segments', async (route) => {
    ids.push(/name="clientId"\r\n\r\n([0-9a-f-]+)/.exec(route.request().postDataBuffer()!.toString('latin1'))![1])
    return cut ? route.abort('internetdisconnected') : route.continue()
  })
  await say(page, await reading([lines[0]], 'hi-IN'))
  await page.getByRole('button', { name: 'Start reading' }).click()
  await expect(page.getByText('Your last words are saved here but not sent yet.')).toBeVisible({ timeout: 40_000 })
  const stop = page.getByRole('button', { name: 'Stop', exact: true })
  await expect(stop).toBeVisible() // the microphone can always be turned off, even while sending has failed
  cut = false
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.locator('.w.ok, .mk').first()).toBeVisible({ timeout: 25_000 })
  await stop.click()
  await expect(page.getByText('1 of 8 sentences read')).toBeVisible({ timeout: 25_000 })
  expect(new Set(ids).size).toBe(1) // every attempt carried the same id, so the server counts it once
})

test('a photo becomes text that can be corrected', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Use a page from your own book' }).click()
  await axe(page)
  await page.locator('input[type=file]').setInputFiles('public/scans/hi-11.jpg')
  await page.getByLabel('Book title (optional)').fill('ईदगाह')
  await page.getByLabel('The author died more than 60 years ago').check()
  await page.getByRole('button', { name: 'Add this page' }).click()
  const third = page.getByRole('textbox', { name: 'Sentence 3', exact: true })
  await expect(third).toHaveValue(/कितना मनोहर/, { timeout: 60_000 })
  await axe(page)
  await third.fill('कितना मनोहर, कितना सुंदर प्रभात है।')
  await third.blur()
  await expect(page.getByText('Saved')).toBeVisible()
  await page.getByRole('button', { name: 'Start reading' }).click()
  await expect(page.locator('.sheet')).toContainText('कितना सुंदर प्रभात')
})

// Two synthetic pages, made for this test: the same words, with and without a drawing.
for (const picture of [true, false]) test(`a photographed page ${picture ? 'with a drawing is described' : 'of text alone gets no description'}`, async ({ page }) => {
  test.setTimeout(240_000)
  const errors = faults(page)
  await fakeMic(page)
  await page.goto('/')
  await page.getByRole('button', { name: 'Use a page from your own book' }).click()
  await page.locator('input[type=file]').setInputFiles(`tests/fixtures/${picture ? 'picture' : 'text'}-page.jpg`)
  await page.getByLabel('I wrote it').check()
  await page.getByRole('button', { name: 'Add this page' }).click()
  await expect(page.getByRole('textbox', { name: 'Sentence 3', exact: true })).toHaveValue(/बच्चे रोज़/, { timeout: 60_000 })
  // What the scan made of the drawing or the page number is taken out, as a reader would.
  const text = ['नदी के किनारे एक छोटा सा गाँव था।', 'गाँव के बीच में पुराना बरगद का पेड़ था।', 'उसकी छाया में बच्चे रोज़ खेलते थे।', 'एक दिन चौपाल पर मुखिया ने सबको बुलाया।', 'उन्होंने कहा कि इस पेड़ की देखभाल हम सब करेंगे।', 'बच्चों ने हर शाम उसे पानी देने का वचन दिया।']
  await page.getByRole('button', { name: 'Start reading' }).click()
  await page.waitForURL(/\/read\//)
  await say(page, await reading(text, 'hi-IN'))
  await page.getByRole('button', { name: 'Start reading' }).click()
  const finished = page.getByText('Every word matches the page.')
  await expect(finished.or(page.locator('.card'))).toBeVisible({ timeout: 60_000 })
  for (let left = await page.locator('.mk').count(); left > 0; left--) {
    await page.getByRole('button', { name: 'I read it right' }).click()
    await expect(page.locator('.mk')).toHaveCount(left - 1)
  }
  // For the page of text, the agent is made to look as if it never answers.
  if (!picture) await page.route('**/api/pages/*/notes', async (route) => route.fulfill({ json: { ...await (await route.fetch()).json(), words: [], looking: true } }))
  await page.getByRole('link', { name: 'Publish without a recap' }).click()

  const described = page.getByRole('textbox', { name: 'Picture on this page', exact: true })
  await expect(page.getByLabel('Title of this page')).not.toHaveValue('', { timeout: 20_000 })
  await expect(described).toHaveCount(picture ? 1 : 0)
  if (picture) await expect(page.getByText('Looking up hard words')).toHaveCount(0, { timeout: 100_000 })
  else await expect(page.getByText('Looking up hard words')).toBeVisible() // and it is published all the same
  await axe(page)
  if (picture) {
    await expect(described).toHaveValue(/पेड़/)
    await described.fill('एक बड़ा पेड़ और उसके नीचे दो बच्चे।')
  }
  const words = await page.getByLabel(/^Meaning of /).count()
  await page.getByRole('button', { name: 'Publish', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Someone can listen to it now.' })).toBeVisible({ timeout: 60_000 })
  await page.getByRole('link', { name: 'Listen as they will' }).click()
  await expect(page.getByText('Sentence 1 of 6')).toBeVisible()
  await axe(page)
  await expect(page.getByRole('heading', { name: 'Picture on this page' })).toHaveCount(picture ? 1 : 0)
  await expect(page.locator('.notes dt')).toHaveCount(words)
  await expect(page.getByText('Written by AI. It can be wrong.')).toHaveCount(picture || words ? 1 : 0)
  expect((await page.request.get(`/api${new URL(page.url()).pathname}/audio?part=picture`)).status()).toBe(picture ? 200 : 404)
  if (picture) await expect(page.locator('.notes')).toContainText('एक बड़ा पेड़ और उसके नीचे दो बच्चे।')
  if (picture) {
    await page.getByLabel('Show the words').check()
    await page.getByRole('button', { name: 'Play', exact: true }).click()
    await expect(page.locator('.now')).toContainText('उसके नीचे दो बच्चे', { timeout: 30_000 }) // spoken before the page
    await expect(page.locator('.now')).toContainText('नदी के किनारे', { timeout: 30_000 })
  }
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `sideways scrolling at ${width}`).toBeLessThanOrEqual(0)
  }
  await page.goto('/')
  await page.getByRole('button', { name: /^Delete this page/ }).click()
  await page.getByRole('button', { name: 'Delete this page', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Your pages' })).toHaveCount(0)
  expect(errors).toEqual([])
})

test('someone else’s page cannot be opened, changed or heard', async ({ page, browser }) => {
  await openPage(page)
  const id = page.url().split('/').at(-1)!
  const other = await (await browser.newContext()).newPage()
  await other.goto(`/read/${id}`)
  await expect(other.getByRole('heading', { name: 'This page is not here' })).toBeVisible()
  for (const [method, path] of [['GET', ''], ['DELETE', ''], ['GET', '/publish'], ['POST', '/publish']] as const) {
    const r = await other.request.fetch(`/api/pages/${id}${path}`, { method })
    expect(r.status(), `${method} ${path}`).toBe(403)
  }
  expect((await page.request.get(`/api/pages/${id}`)).status()).toBe(200)
})

test('wrong uploads are refused with a reason', async ({ request }) => {
  const send = (file: Buffer, fields = {}) => request.post('/api/pages', { multipart: { file: { name: 'page.jpg', mimeType: 'image/jpeg', buffer: file }, language: 'hi-IN', rightsBasis: 'public-domain', ...fields } })
  expect((await (await send(Buffer.from('<svg onload=alert(1)>'))).json()).error.code).toBe('file')
  expect((await send(Buffer.from([0xff, 0xd8, 0xff]), { rightsBasis: 'because' })).status()).toBe(400)
  expect((await send(Buffer.from([0xff, 0xd8, 0xff]), { language: 'xx' })).status()).toBe(400)
  expect((await request.post('/api/pages', { data: { sampleId: 'hi1' }, headers: { origin: 'https://evil.example' } })).status()).toBe(403)
  expect((await request.get('/api/cron')).status()).toBe(401)
})

for (const lang of ['hi', 'mr', 'bn', 'ta', 'te', 'kn', 'ml', 'gu', 'pa', 'od']) {
  test(`the first screen holds together in ${lang}, on a phone too`, async ({ page, context, baseURL }) => {
    const errors = faults(page)
    await context.addCookies([{ name: 'vachan_ui', value: lang, url: baseURL! }])
    for (const width of [1440, 360]) {
      await page.setViewportSize({ width, height: 800 })
      await page.goto('/')
      await expect(page.locator(`input[value="${lang}-IN"]`)).toBeChecked()
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `no sideways scrolling at ${width}`).toBe(true)
    }
    await expect(page.locator('.ways a[href="/accuracy"]')).toBeVisible() // the header has no room for it on a phone
    await axe(page)
    expect(errors).toEqual([])
  })
}

test('the example shows every step without a microphone, and calls nothing', async ({ page }) => {
  const errors = faults(page), calls: string[] = []
  page.on('request', (r) => { if (/\/api\//.test(r.url())) calls.push(r.url()) })
  await page.goto('/')
  await page.getByRole('link', { name: 'Watch an example, no microphone' }).click()
  await axe(page)
  await page.getByRole('button', { name: 'Start the example' }).click()
  await expect(page.locator('.w.inking').first()).toBeVisible()
  await expect(page.getByText('All three were noticed.')).toBeVisible({ timeout: 40_000 })
  await expect(page.locator('.mk')).toHaveCount(3)
  await axe(page)
  for (const width of [320, 390, 768]) {
    await page.setViewportSize({ width, height: 844 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `sideways scrolling at ${width}`).toBeLessThanOrEqual(0)
  }
  await page.getByRole('button', { name: 'Hear that moment' }).click()
  for (const left of [2, 1]) {
    await page.getByRole('button', { name: 'Hear the sentence read again' }).click()
    await expect(page.locator('.mk')).toHaveCount(left, { timeout: 15_000 })
  }
  await page.getByRole('button', { name: /^The page is wrong: use/ }).click()
  await expect(page.getByText('Every word matches the page.')).toBeVisible()
  await expect(page.locator('.sheet')).toContainText('कुछ अजीब रौनक')
  await page.getByRole('button', { name: 'Next: say it back' }).click()
  await expect(page.locator('.points li')).toHaveCount(5)
  await axe(page)
  await page.getByRole('button', { name: 'Skip to tomorrow' }).click()
  await expect(page.locator('.points .missed')).toHaveCount(0)
  await expect(page.locator('.points li')).toHaveCount(5)
  await axe(page)
  await page.getByRole('button', { name: 'Next: into the club’s book' }).click()
  await expect(page.getByText('A friend has read page 2.')).toBeVisible()
  await axe(page)
  await expect(page.getByRole('link', { name: 'Open the example club' })).toHaveAttribute('href', '/club/example-club-idgah')
  await page.getByRole('link', { name: 'Read a page yourself' }).click()
  await expect(page.getByRole('button', { name: 'Read this aloud' })).toBeVisible()
  expect(calls).toEqual([])
  expect(errors).toEqual([])
})

test('Cowork can find a page through the connector, and its link opens in that language', async ({ page, request }) => {
  const call = (body: object) => request.post('/api/mcp', { data: { jsonrpc: '2.0', id: 1, ...body } })
  expect((await (await call({ method: 'tools/list' })).json()).result.tools).toHaveLength(5)
  const found = (await (await call({ method: 'tools/call', params: { name: 'find_page', arguments: { language: 'mr-IN' } } })).json()).result.structuredContent
  const done = (await (await call({ method: 'tools/call', params: { name: 'open_page', arguments: { link: SAMPLE } } })).json()).result.structuredContent
  expect(done.text).toContain('ईद')
  const club = (await (await call({ method: 'tools/call', params: { name: 'club_status', arguments: { link: 'https://vachan-gamma.vercel.app/club/example-club-idgah' } } })).json()).result.structuredContent
  expect([club.pages_finished, club.pages_in_book, club.example_read_by_a_computer]).toEqual([5, 5, true])
  expect((await (await call({ method: 'tools/call', params: { name: 'pages_wanted', arguments: { language: 'hi-IN' } } })).json()).result.structuredContent.requests).toBeInstanceOf(Array)
  expect((await request.get('/api/mcp')).status()).toBe(405)
  expect((await request.post('/api/mcp', { data: Buffer.from('{'), headers: { 'content-type': 'application/json' } })).status()).toBe(400)
  expect((await request.post('/api/mcp', { data: {}, headers: { origin: 'https://elsewhere.test' } })).status()).toBe(403)
  await page.goto('/cowork')
  await axe(page)
  await page.setViewportSize({ width: 320, height: 800 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  await page.goto(new URL(found.read_it_here).search)
  await expect(page.locator('.leaf')).toHaveAttribute('aria-label', found.book)
  await page.getByRole('link', { name: 'Plan your reading with Sarvam Cowork' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Plan your reading with Sarvam Cowork')
})

test('a listener reads the page in another language, and a refusal is said', async ({ page }) => {
  // Sarvam's side is played here. A real call is made by hand, see docs/testing.md.
  let fail = false
  await page.route('**/translate', (r) => (fail ? r.fulfill({ status: 429, json: { error: { code: 'limit', message: 'x', retryable: false } } }) : r.fulfill({ json: { text: ['Today is Eid.'] } })))
  await page.goto(SAMPLE)
  const box = page.getByRole('region', { name: 'Read this page in another language' })
  await expect(box.getByRole('option', { name: 'हिन्दी' })).toHaveCount(0) // the page's own language
  await box.getByRole('button', { name: 'Translate' }).click()
  await expect(box.getByText('Today is Eid.')).toBeVisible()
  await expect(box.getByRole('status')).toHaveText('Translated by a computer. It can be wrong.')
  await axe(page)
  fail = true
  await box.getByRole('button', { name: 'Translate' }).click()
  await expect(box.getByRole('status')).toHaveClass('problem')
  await expect(box.getByText('Today is Eid.')).toHaveCount(0)
  for (const language of ['hi-IN', 'xx', null]) expect((await page.request.post('/api/listen/sample-idgah-hindi/translate', { data: { language } })).status()).toBe(400)
})

test('the example goes on when its sound cannot be played', async ({ page }) => {
  await page.route('**/help/example-*.mp3', (r) => r.abort())
  await page.goto('/example')
  await page.getByRole('button', { name: 'Start the example' }).click()
  await expect(page.getByText('All three were noticed.')).toBeVisible()
  await expect(page.locator('.mk')).toHaveCount(3)
})

test('a page comes back on a later day, with the book’s own line for what was missed', async ({ page }) => {
  await openPage(page)
  const id = page.url().split('/').at(-1)!
  const points = [{ point: 'ईद आयी है।', quote: 'आज ईद आयी है', covered: true }, { point: 'गाँव में हलचल है।', quote: 'गाँव में कितनी हलचल है', covered: false }]
  const told = (days: number) => db()`insert into recaps (page_id, audio_key, text, points, created_at) values (${id}, 'recaps/none.mp3', 'ईद आयी है।', ${JSON.stringify(points)}::jsonb, now() - make_interval(days => ${days}))
    on conflict (page_id) do update set created_at = excluded.created_at`
  const again = page.getByRole('link', { name: /^Time to remember/ })
  await told(0)
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Your pages' })).toBeVisible()
  await expect(again).toHaveCount(0) // said back today
  await expect(page.getByText(/^Days read in a row/)).toHaveCount(0) // opened, but not read
  await db()`insert into segments (page_id, client_id, sequence, audio_key, seconds, status, created_at) select ${id}, d::text, d, 'segments/none.wav', 1, 'done', now() - make_interval(days => d) from generate_series(0, 2) d`
  await told(2)
  await page.reload()
  await expect(page.getByText('Days read in a row: 3')).toBeVisible()
  // A plan stands at the top of the shelf.
  await page.getByRole('button', { name: 'Make a reading plan' }).click()
  await axe(page)
  const by = new Date(Date.now() + 9 * 86_400_000).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
  await page.getByLabel('Title of the book').fill('Idgah')
  await page.getByLabel('Finish by').fill(by)
  await page.getByLabel(/^After what/).fill('After dinner')
  await page.getByRole('button', { name: 'Save the plan' }).click()
  await expect(page.getByText('Evenings left: 10.')).toBeVisible()
  await expect(page.getByText(/My reading time: After dinner, 8:30/)).toBeVisible()
  const plan = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Put it in my calendar' }).click()
  expect(readFileSync(await (await plan).path(), 'utf8')).toContain('RRULE:FREQ=DAILY;UNTIL=')
  await axe(page)
  await again.click()
  // Only what was left out is asked for, and the old answers are not shown.
  await expect(page.locator('.points q')).toHaveText(['गाँव में कितनी हलचल है'])
  await expect(page.getByText('Last time, a few things were left out.')).toBeVisible()
  await expect(page.getByText('ईद आयी है।', { exact: true })).toHaveCount(0)
  await axe(page)
  // After telling (stored here, not spoken), the practice appears.
  await told(0)
  await db()`update pages set insights = ${JSON.stringify({ title: 'ईद', points, why: { question: 'गाँव में हलचल क्यों है?', quote: 'ईदगाह जाने की तैयारियाँ हो रही हैं' } })}::jsonb where id = ${id}`
  await db()`insert into tellings (page_id, points) values (${id}, '[true,false]'), (${id}, '[true,true]')`
  await db()`insert into slips (sentence_id, word_index, word, created_at) select id, 1, split_part(text, ' ', 2), now() - interval '1 day' from sentences where page_id = ${id} and position = 0`
  await page.reload()
  await expect(page.getByText('Points you remembered each time: 1/2, 2/2')).toBeVisible()
  await expect(page.getByText('This page comes back on your first screen on')).toBeVisible()
  const line = page.getByRole('group', { name: 'Line 1' })
  await line.getByRole('button').first().click()
  await expect(line.getByText(/^(Yes, that is the word\.|The book says: .+)$/)).toBeVisible()
  await expect(line.getByRole('button')).toHaveCount(0)
  await expect(page.getByText('ईदगाह जाने की तैयारियाँ हो रही हैं')).toHaveCount(0)
  await page.getByRole('button', { name: 'Show the book’s line' }).click()
  await expect(page.getByText('ईदगाह जाने की तैयारियाँ हो रही हैं')).toBeVisible()
  await page.getByRole('button', { name: 'Said it again' }).click()
  await expect(page.getByText('Done. You know these words now.')).toBeVisible()
  await narrow(page)
  const file = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Put the days in my calendar' }).click()
  expect(readFileSync(await (await file).path(), 'utf8').match(/BEGIN:VEVENT/g)).toHaveLength(3)
  await axe(page)
  await page.request.delete(`/api/pages/${id}`)
})
