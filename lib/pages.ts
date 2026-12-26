import { db, type Mismatch, type Page, type Sentence, type Take } from './db.ts'
import { ApiError } from './errors.ts'
import { currentReader } from './session.ts'

export type FullPage = { page: Page; sentences: Sentence[]; mismatches: Mismatch[]; takes: Take[] }

/** The four reads that make up a page, to run on their own or at the end of a write. */
export const pageQueries = (sql: ReturnType<typeof db>, id: string) => [
  sql`select * from pages where id = ${id}`,
  sql`select * from sentences where page_id = ${id} order by position`,
  sql`select m.* from mismatches m join sentences s on s.id = m.sentence_id where s.page_id = ${id} and m.resolution is null order by s.position, m.word_index`,
  sql`select t.* from takes t join sentences s on s.id = t.sentence_id where s.page_id = ${id} order by t.created_at`,
]
export const toPage = ([pages, sentences, mismatches, takes]: Record<string, any>[][]): FullPage | null =>
  pages[0] ? { page: pages[0] as Page, sentences: sentences as Sentence[], mismatches: mismatches as Mismatch[], takes: takes as Take[] } : null

export async function fullPage(id: string): Promise<FullPage | null> {
  const sql = db()
  return toPage(await sql.transaction(pageQueries(sql, id)))
}

/** Loads a page for its owner. Someone else's page is refused, not described. */
export async function ownPage(id: string): Promise<FullPage & { reader: string }> {
  const [reader, full] = await Promise.all([currentReader(), fullPage(id)])
  if (!full) throw new ApiError(404, 'not_found', 'This page does not exist.')
  if (!reader || full.page.reader_id !== reader) throw new ApiError(403, 'not_owner', 'This page belongs to another reader.')
  return { ...full, reader }
}
