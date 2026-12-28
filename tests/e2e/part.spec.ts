import { expect, test } from '@playwright/test'
import parts from '../../lib/parts.json' with { type: 'json' }
import { axe, faults, narrow } from './helpers.ts'
import { fakeMic, reading, say, voice } from './voice.ts'

// Uses real speech recognition for three short lines, and speaks one title.
test('a scene stops at the reader’s lines, checks them, and the talking page says which voices are computers', async ({ page }) => {
  test.setTimeout(240_000)
  const errors = faults(page), scene = parts[0], mine = scene.lines.filter((l) => l.who === scene.you).map((l) => l.text)
  const audio = await Promise.all(mine.map((l) => reading([l], 'hi-IN')))
  await voice(mine[0], 'hi-IN')
  await fakeMic(page)
  await page.goto('/')
  await page.getByRole('button', { name: `Read a scene with a part: you are ${scene.names.hamid}` }).click()
  await page.waitForURL(/\/read\//)
  await expect(page.getByText(`You are ${scene.names.hamid}.`, { exact: false }).first()).toBeVisible()
  await axe(page); await narrow(page)
  await say(page, audio[0])
  await page.getByRole('button', { name: 'Begin the scene' }).click()
  for (const [i, text] of mine.entries()) {
    await expect(page.locator('.lines [aria-current]')).toContainText(text, { timeout: 40_000 }) // the computer has spoken the lines before it
    await expect(page.getByRole('button', { name: 'I said it' })).toBeVisible({ timeout: 15_000 })
    if (i === 0) await page.screenshot({ path: 'test-results/scene.png' })
    await expect(page.getByRole('button', { name: 'I said it' })).toHaveCount(0, { timeout: 25_000 }) // it goes on by itself after a pause
    if (audio[i + 1]) await say(page, audio[i + 1])
  }
  await expect(page.locator('.sheet')).toBeVisible({ timeout: 60_000 }) // every line is there: the usual screen
  const id = page.url().split('/').at(-1)!
  for (let left = await page.locator('.mk').count(); left > 0; left--) {
    if (!(await page.locator('.card').count())) await page.locator('.mk').first().click()
    await page.getByRole('button', { name: 'I read it right' }).click()
    await expect(page.locator('.mk')).toHaveCount(left - 1)
  }
  await axe(page)
  // Nobody can record over the computer's lines.
  const { sentences } = await (await page.request.get(`/api/pages/${id}`)).json()
  expect(sentences.filter((s: { given: boolean }) => s.given)).toHaveLength(12)
  await page.goto(`/read/${id}/publish`)
  await expect(page.getByLabel('Title of this page')).not.toHaveValue('', { timeout: 20_000 })
  await page.getByRole('button', { name: 'Publish', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Someone can listen to it now.' })).toBeVisible({ timeout: 60_000 })
  await page.getByRole('link', { name: 'Listen as they will' }).click()
  await expect(page.getByText('A computer voice reads the other parts.')).toBeVisible()
  await expect(page.getByText('Sentence 1 of 15')).toBeVisible()
  await axe(page)
  // Deleting the page must not take the shared recordings with it: the next visitor needs them.
  await page.request.delete(`/api/pages/${id}`)
  const next = await (await page.request.post('/api/pages', { data: { sampleId: scene.id } })).json()
  const view = await (await page.request.get(`/api/pages/${next.pageId}`)).json()
  expect((await page.request.get(`/api/pages/${next.pageId}/sentences/${view.sentences[0].id}/audio`)).status()).toBe(200)
  await page.request.delete(`/api/pages/${next.pageId}`)
  expect(errors).toEqual([])
})
