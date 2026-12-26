import { after } from 'next/server'
import { db } from '@/lib/db'
import { ApiError } from '@/lib/errors'
import { remove } from '@/lib/files'
import { blocksToSentences } from '@/lib/intake'
import { fullPage, ownPage } from '@/lib/pages'
import { meterFor } from '@/lib/limits'
import { describePicture } from '@/lib/notes'
import { route } from '@/lib/route'
import { parsed } from '@/lib/sarvam'
import { view } from '@/lib/view'

export const GET = route(async (_req, { id }) => {
  let full = await ownPage(id)
  if (full.page.status === 'parsing' && full.page.parse_job_id) {
    const sql = db()
    const r = await parsed(full.page.parse_job_id)
    if (r.state === 'failed') await sql`update pages set status = 'failed' where id = ${id} and status = 'parsing'`
    if (r.state === 'done') {
      const list = blocksToSentences(r.blocks).map((s, position) => ({ ...s, position }))
      if (!list.length) await sql`update pages set status = 'failed' where id = ${id} and status = 'parsing'`
      // Two polls can arrive together. Only the one that changes the status inserts the sentences.
      else {
        const [won] = await sql`
        with p as (update pages set status = 'review' where id = ${id} and status = 'parsing' returning id)
        insert into sentences (page_id, position, paragraph, text, original_text, block_box)
        select p.id, x.position, x.paragraph, x.text, x.text, x.box from p, jsonb_to_recordset(${JSON.stringify(list)}::jsonb) as x(position int, paragraph int, text text, box jsonb) returning id`
        const { page, reader } = full
        if (won) after(() => describePicture(page, meterFor(reader)).catch(() => {})) // no description; the reason is in the log
      }
    }
    if (r.state !== 'working') full = { ...(await fullPage(id))!, reader: full.reader }
  }
  return Response.json(view(full))
})

/** `start`: the text is checked, begin reading. `endHere`: this sitting ends after the last sentence that was read. */
export const PATCH = route(async (req, { id }) => {
  const { page, sentences } = await ownPage(id)
  const body = await req.json().catch(() => ({}))
  const sql = db()
  if (body.action === 'start') {
    if (page.status !== 'review') throw new ApiError(409, 'state', 'This page is already open for reading.')
    await sql`update pages set status = 'reading' where id = ${id} and status = 'review'`
  } else if (body.action === 'endHere') {
    if (page.status !== 'reading') throw new ApiError(409, 'state', 'This page cannot be shortened now.')
    const last = sentences.findLast((s) => s.reading.some((w) => w && w.st !== 'skipped'))
    if (!last) throw new ApiError(409, 'state', 'Read at least one sentence first.')
    await sql`delete from sentences where page_id = ${id} and position > ${last.position}`
  } else throw new ApiError(400, 'action', 'Unknown action.')
  return Response.json(view({ ...(await fullPage(id))! }))
})

export const DELETE = route(async (_req, { id }) => {
  await ownPage(id)
  const sql = db()
  const keys = await pageFiles(id)
  await sql`delete from pages where id = ${id}`
  await remove(keys)
  return new Response(null, { status: 204 })
})

async function pageFiles(id: string): Promise<string[]> {
  const rows = await db()`
    select image_key as k from pages where id = ${id}
    union all select audio_key from segments where page_id = ${id}
    union all select c->>'key' from takes t join sentences s on s.id = t.sentence_id, jsonb_array_elements(t.clips) c where s.page_id = ${id} and t.source = 'repaired'
    union all select audio_key from recaps where page_id = ${id}
    union all select unnest(array[audio_key, epub_key, spoken->>'title', spoken->>'repairs', spoken->>'previously', spoken->>'picture']) from publications where page_id = ${id}
    union all select n.audio_key from notes n join publications p on p.id = n.publication_id where p.page_id = ${id}`
  return [...new Set(rows.map((r) => r.k).filter(Boolean))] as string[]
}
