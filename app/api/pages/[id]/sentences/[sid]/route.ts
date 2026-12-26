import { db } from '@/lib/db'
import { ApiError } from '@/lib/errors'
import { fullPage, ownPage } from '@/lib/pages'
import { route } from '@/lib/route'
import { view } from '@/lib/view'

/** Correct the scanned text before reading. An empty sentence is removed. */
export const PATCH = route(async (req, { id, sid }) => {
  const { page, sentences } = await ownPage(id)
  if (page.status !== 'review') throw new ApiError(409, 'state', 'The text can be edited before reading starts.')
  if (!sentences.some((s) => s.id === sid)) throw new ApiError(404, 'not_found', 'That sentence is not on this page.')
  const { text } = await req.json().catch(() => ({}))
  if (typeof text !== 'string' || text.length > 2000) throw new ApiError(400, 'text', 'A sentence can be up to 2,000 characters.')
  const value = text.replace(/\s+/g, ' ').trim()
  const sql = db()
  if (value) await sql`update sentences set text = ${value} where id = ${sid} and page_id = ${id}`
  else if (sentences.length === 1) throw new ApiError(400, 'text', 'A page needs at least one sentence.')
  else await sql`delete from sentences where id = ${sid} and page_id = ${id}`
  return Response.json(view((await fullPage(id))!))
})
