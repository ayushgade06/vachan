// A name, joining a guest to an account, and leaving for good.
import { db } from './db.ts'
import { ApiError } from './errors.ts'
import { remove } from './files.ts'
import { pageFiles } from './pages.ts'
import { forgetVoice } from './repair.ts'

type Sql = ReturnType<typeof db>
export const cleanName = (v: unknown) => {
  const name = typeof v === 'string' ? v.replace(/[\p{C}\s]+/gu, ' ').trim() : ''
  return name.length >= 2 && name.length <= 40 ? name : null
}
export async function nameOf(reader: string | null): Promise<string> {
  if (!reader) return ''
  const [p] = await db()`select name from people where reader_id = ${reader}`
  return p?.name ?? ''
}
/** The name others see. Asked once: if none is stored, `given` must hold one. */
export async function needName(reader: string, given: unknown): Promise<string> {
  const name = cleanName(given) ?? (given ? null : await nameOf(reader))
  if (!name) throw new ApiError(400, 'name', 'Give a name of 2 to 40 characters.')
  if (given) await db()`insert into people (reader_id, name) values (${reader}, ${name}) on conflict (reader_id) do update set name = excluded.name`
  return name
}

/** Everything a guest has, moved to an account in one transaction. Where both have a row for the same thing, the account's stays. */
export const mergeQueries = (sql: Sql, from: string, to: string) => [
  sql`update pages set reader_id = ${to} where reader_id = ${from}`,
  sql`update usage set reader_id = ${to} where reader_id = ${from}`,
  sql`update voices set reader_id = ${to} where reader_id = ${from} and not exists (select 1 from voices where reader_id = ${to})`,
  sql`update clubs set host = ${to} where host = ${from}`,
  sql`update members m set reader_id = ${to} where reader_id = ${from} and not exists (select 1 from members x where x.club_id = m.club_id and x.reader_id = ${to})`,
  sql`delete from members where reader_id = ${from}`,
  sql`update club_pages set claimed_by = ${to} where claimed_by = ${from}`,
  sql`update heard h set reader_id = ${to} where reader_id = ${from} and not exists (select 1 from heard x where x.club_page_id = h.club_page_id and x.reader_id = ${to})`,
  sql`delete from heard where reader_id = ${from}`,
  sql`update comments set reader_id = ${to} where reader_id = ${from}`,
  sql`update reports r set reader_id = ${to} where reader_id = ${from} and not exists (select 1 from reports x where x.kind = r.kind and x.target_id = r.target_id and x.reader_id = ${to})`,
  sql`update votes v set reader_id = ${to} where reader_id = ${from} and not exists (select 1 from votes x where x.club_id = v.club_id and x.reader_id = ${to})`,
  sql`delete from votes where reader_id = ${from}`,
  sql`update requests set reader_id = ${to} where reader_id = ${from}`,
  sql`update requests set claimed_by = ${to} where claimed_by = ${from}`,
  sql`update ears e set reader_id = ${to} where reader_id = ${from} and not exists (select 1 from ears x where x.publication_id = e.publication_id and x.sentence is not distinct from e.sentence and x.reader_id = ${to})`,
  sql`update notes set reader_id = ${to} where reader_id = ${from}`,
  sql`update pushes set reader_id = ${to} where reader_id = ${from}`,
  sql`update people a set name = coalesce(nullif(a.name, ''), g.name), plan = coalesce(a.plan, g.plan) from people g where a.reader_id = ${to} and g.reader_id = ${from}`,
  sql`delete from people where reader_id = ${from}`,
]
/** Joins the guest in this browser to an account. A reader who already has an account of their own is never merged. */
export async function merge(from: string, to: string) {
  const sql = db()
  const [other] = await sql`select 1 from people where reader_id = ${from} and user_id is not null`
  if (from === to || other) throw new ApiError(409, 'state', 'These pages already belong to an account.')
  await sql.transaction(mergeQueries(sql, from, to))
}
/** Whether a guest would lose anything by moving to another reader. */
export async function hasAnything(reader: string): Promise<boolean> {
  const [r] = await db()`select exists (select 1 from pages where reader_id = ${reader}) or exists (select 1 from members where reader_id = ${reader} and removed_at is null) or exists (select 1 from requests where reader_id = ${reader}) as any`
  return r.any
}

/** Deletes a person: pages with their files and links, clubs or their place in them, words, requests and the sign-in user. */
export async function forgetPerson(reader: string) {
  const sql = db()
  await forgetVoice(reader).catch(() => {}) // the daily job deletes it within 24 hours if this fails
  const pages = await sql`select id from pages where reader_id = ${reader}`
  const files = [...(await Promise.all(pages.map((p) => pageFiles(p.id)))).flat(), ...(await sql`select audio_key from notes where reader_id = ${reader}`).map((n) => n.audio_key)]
  const [me] = await sql`select user_id from people where reader_id = ${reader}`
  await sql.transaction([
    ...(me?.user_id ? [sql`delete from neon_auth."user" where id::text = ${me.user_id}`] : []), // its sessions go with it
    sql`delete from pages where reader_id = ${reader}`,
    // A club with other members goes on, hosted by whoever has been there longest. A class ends: no pupil may take the teacher's place.
    sql`update clubs c set host = n.reader_id from (select distinct on (club_id) club_id, reader_id from members where reader_id <> ${reader} and removed_at is null order by club_id, joined_at) n where n.club_id = c.id and c.host = ${reader} and not c.classroom`,
    sql`delete from clubs where host = ${reader}`,
    sql`update club_pages set claimed_by = null, claimed_at = null where claimed_by = ${reader}`,
    sql`update requests set claimed_by = null, claimed_at = null, club_id = null where claimed_by = ${reader}`,
    ...['members', 'heard', 'comments', 'reports', 'votes', 'requests', 'ears', 'pushes', 'notes', 'people'].map((t) => sql.query(`delete from ${t} where reader_id = $1`, [reader])),
  ]) // what was spent today stays counted, under an id that no longer means anyone
  await remove(files)
}
