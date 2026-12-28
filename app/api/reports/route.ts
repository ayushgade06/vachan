import { findClub, slotsOf, talkOpen } from '@/lib/clubs'
import { db } from '@/lib/db'
import { ApiError } from '@/lib/errors'
import { line } from '@/lib/notes'
import { route } from '@/lib/route'
import { ensureReader } from '@/lib/session'

/**
 * Two people reporting the same thing hides it until the site's owner has looked. A new browser costs nothing, so only
 * people who signed in are counted. In a club, where only members can report a comment, every member is.
 */
const ENOUGH = 2

export const POST = route(async (req) => {
  const reader = await ensureReader(), sql = db()
  const body = (await req.json().catch(() => null)) ?? {}
  const { kind, target } = body
  if (typeof target !== 'string' || !/^[\w-]{10,40}$/.test(target)) throw new ApiError(404, 'not_found', 'Not found.')
  const id = await targetOf(kind, target, reader)
  if (!id) throw new ApiError(404, 'not_found', 'Not found.')
  const [{ n }] = await sql`select count(*)::int as n from reports where reader_id = ${reader} and created_at > now() - interval '1 day'`
  if (n >= 20) throw new ApiError(429, 'many', 'That is enough for one day. Try again tomorrow.')
  await sql`insert into reports (kind, target_id, reader_id, reason) values (${kind}, ${id}, ${reader}, ${line(body.reason, 300)}) on conflict do nothing`
  const full = sql`(select count(*) from reports r where kind = ${kind} and target_id = ${id} and (kind = 'comment' or exists (select 1 from people p where p.reader_id = r.reader_id and p.user_id is not null))) >= ${ENOUGH}`
  if (kind === 'comment') await sql`update comments set hidden_at = now() where id = ${id} and hidden_at is null and ${full}`
  if (kind === 'request') await sql`update requests set hidden_at = now() where id = ${id} and hidden_at is null and ${full}`
  if (kind === 'page') await sql`update publications set hidden_at = now() where id = ${id} and hidden_at is null and ${full}`
  if (kind === 'club') await sql`update clubs set hidden_at = now() where id = ${id} and hidden_at is null and ${full}`
  return Response.json({ ok: true }, { status: 201 })
})

/** The thing itself, if this person can see it. Pages and clubs are named by their public link. */
async function targetOf(kind: unknown, target: string, reader: string): Promise<string | null> {
  const sql = db(), uuid = /^[0-9a-f-]{36}$/.test(target)
  if (kind === 'page') return (await sql`select id from publications where public_id = ${target}`)[0]?.id ?? null
  if (kind === 'club') return (await sql`select id from clubs where public_id = ${target} and not example`)[0]?.id ?? null
  if (kind === 'request' && uuid) return (await sql`select id from requests where id = ${target} and hidden_at is null`)[0]?.id ?? null
  if (kind !== 'comment' || !uuid) return null
  const [x] = await sql`select x.club_page_id, c.public_id from comments x join club_pages p on p.id = x.club_page_id join clubs c on c.id = p.club_id where x.id = ${target}`
  const club = x && await findClub(x.public_id, reader)
  const slot = club && (await slotsOf(club.id, reader)).find((s) => s.id === x.club_page_id)
  return slot && talkOpen({ member: club.member, finished: !!slot.public_id, mine: slot.page_reader === reader, heard: !!slot.heard_at }) ? target : null
}
