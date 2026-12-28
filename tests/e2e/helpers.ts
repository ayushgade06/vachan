import AxeBuilder from '@axe-core/playwright'
import { expect, type Page } from '@playwright/test'
import { db } from '../../lib/db.ts'

export const faults = (page: Page) => {
  const list: string[] = []
  page.on('pageerror', (e) => list.push(e.message))
  page.on('console', (m) => { if (m.type() === 'error' && !/status of 4\d\d/.test(m.text())) list.push(m.text()) })
  return list
}
export const axe = async (page: Page) => {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(' | ')}`)).toEqual([])
}
export const narrow = async (page: Page) => {
  const was = page.viewportSize()!
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `sideways scrolling at ${width}`).toBeLessThanOrEqual(0)
  }
  await page.setViewportSize(was)
}
/** Publishes a page without a voice, so a test costs nothing. The real way is the first test in app.spec.ts. */
export async function publishFree(pageId: string, reader: string, listed = false) {
  const id = crypto.randomUUID().replaceAll('-', '').slice(0, 22)
  await db()`with p as (update pages set status = 'published' where id = ${pageId} returning id)
    insert into publications (page_id, public_id, title, reader_name, audio_key, epub_key, seconds, repaired_count, timeline, spoken, listed) select id, ${id}, 'Test page', ${reader}, 'test/none.mp3', 'test/none.epub', 60, 0, (select jsonb_agg(jsonb_build_object('id', id, 'text', text, 'start', position * 5, 'end', position * 5 + 4, 'repaired', false, 'paragraph', 0) order by position) from sentences where page_id = ${pageId}), '{}', ${listed} from p`
  return id
}
