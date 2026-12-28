// Where a page is going: a place in a club's book, or a request someone made. Both are claimed first.
import { db } from './db.ts'
import { ApiError } from './errors.ts'
import type { Lang } from './languages.ts'

export type Place = { table: 'club_pages' | 'requests'; id: string; pageId: string | null; sample: string | null; title: string; author: string; language: Lang }

export async function placeFor(body: Record<string, unknown>, reader: string): Promise<Place | null> {
  const id = body.clubPage ?? body.request
  if (id === undefined) return null
  if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/.test(id)) throw new ApiError(404, 'not_found', 'Not found.')
  const sql = db()
  const [p] = body.clubPage
    ? await sql`select p.page_id, p.sample_id, c.title, c.author, c.language from club_pages p join clubs c on c.id = p.club_id join members m on m.club_id = c.id and m.reader_id = ${reader} and m.removed_at is null
        where p.id = ${id} and p.claimed_by = ${reader} and c.ended_at is null and not c.example`
    : await sql`select page_id, null as sample_id, title, author, language from requests where id = ${id} and claimed_by = ${reader} and hidden_at is null`
  if (!p) throw new ApiError(409, 'taken', 'Someone else has just taken this page.')
  return { table: body.clubPage ? 'club_pages' : 'requests', id, pageId: p.page_id, sample: p.sample_id, title: p.title, author: p.author, language: p.language }
}
/** Ties the new page to its place, unless the claim was lost in the meantime. The page then stays the reader's own. */
export const take = (place: Place, pageId: string, reader: string) =>
  db().query(`update ${place.table} set page_id = $1 where id = $2 and claimed_by = $3 and page_id is null`, [pageId, place.id, reader])
