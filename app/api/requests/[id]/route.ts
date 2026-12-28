import { findClub } from '@/lib/clubs'
import { db } from '@/lib/db'
import { ApiError } from '@/lib/errors'
import { needName } from '@/lib/people'
import { requestsFor } from '@/lib/requests'
import { route } from '@/lib/route'
import { ensureReader } from '@/lib/session'

/** claim: read it yourself, or for a club you are in; three at a time. release: give it back, or, for the person who asked, take it back. remove: the person who asked takes it away. */
export const POST = route(async (req, { id }) => {
  const reader = await ensureReader(), sql = db()
  const body = (await req.json().catch(() => null)) ?? {}
  if (body.action === 'claim') {
    const club = body.club ? await findClub(String(body.club), reader) : null
    if (body.club && (!club?.member || club.ended_at || club.classroom)) throw new ApiError(403, 'member', 'Only members can do this.')
    await needName(reader, body.myName)
    const [{ n }] = await sql`select count(*)::int as n from requests r where claimed_by = ${reader} and id <> ${id} and claimed_at > now() - interval '3 days' and not exists (select 1 from publications b where b.page_id = r.page_id)`
    if (n >= 3) throw new ApiError(409, 'three', 'You already have three pages to read. Finish one, or give one back.')
    const [got] = await sql`update requests r set claimed_by = ${reader}, claimed_at = case when claimed_by = ${reader} and claimed_at > now() - interval '3 days' then claimed_at else now() end, club_id = ${club?.id ?? null}, page_id = case when claimed_by = ${reader} then page_id end
      where id = ${id} and hidden_at is null and reader_id <> ${reader} and not exists (select 1 from publications b where b.page_id = r.page_id)
        and (claimed_by is null or claimed_by = ${reader} or claimed_at < now() - interval '3 days') returning id`
    if (!got) throw new ApiError(409, 'taken', 'Someone else has just taken this page.')
  } else if (body.action === 'release') {
    await sql`update requests r set claimed_by = null, claimed_at = null, club_id = null, page_id = null where id = ${id} and (claimed_by = ${reader} or reader_id = ${reader}) and not exists (select 1 from publications b where b.page_id = r.page_id)`
  } else if (body.action === 'remove') {
    await sql`delete from requests where id = ${id} and reader_id = ${reader}`
  } else throw new ApiError(400, 'action', 'Unknown action.')
  return Response.json(await requestsFor(reader))
})
