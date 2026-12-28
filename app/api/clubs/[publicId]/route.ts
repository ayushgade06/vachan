import { classCode, clubView, findClub, MOST_MEMBERS, nextFor, slotsOf, type Club } from '@/lib/clubs'
import { db } from '@/lib/db'
import { ApiError } from '@/lib/errors'
import { line } from '@/lib/notes'
import { needName } from '@/lib/people'
import { publicId as newId, route } from '@/lib/route'
import { currentReader, ensureReader } from '@/lib/session'

const uuid = (v: unknown) => { if (typeof v !== 'string' || !/^[0-9a-f-]{36}$/.test(v)) throw new ApiError(404, 'not_found', 'Not found.'); return v }
async function find(publicId: string, reader: string | null) {
  const club = await findClub(publicId, reader)
  if (!club) throw new ApiError(404, 'not_found', 'This club does not exist.')
  return club
}
const view = async (publicId: string, reader: string | null) => Response.json(await clubView(await find(publicId, reader), reader))

export const GET = route(async (_req, { publicId }) => view(publicId, await currentReader()))

/** Everything that changes a club: {action, ...}. Each action names who may do it. */
export const POST = route(async (req, { publicId }) => {
  const reader = await ensureReader(), club = await find(publicId, reader), sql = db()
  const body = (await req.json().catch(() => null)) ?? {}
  if (club.example) throw new ApiError(409, 'example', 'This is an example. Start a club of your own to take part.')
  if (club.ended_at && !['leave', 'list', 'contest'].includes(body.action)) throw new ApiError(409, 'ended', 'This club has ended. Its book still plays.')
  const member = () => { if (!club.member) throw new ApiError(403, 'member', 'Only members can do this.') }
  const noClass = () => { if (club.classroom) throw new ApiError(409, 'class', 'A class does not have this.') }
  const host = () => { if (!club.isHost) throw new ApiError(403, 'host', 'Only the host can do this.') }

  switch (body.action) {
    case 'join': {
      if (club.member) break
      if (club.removed || body.invite !== club.invite) throw new ApiError(403, 'invite', 'This invitation does not work. Ask the host for a new link.')
      await needName(reader, body.myName)
      // Locking the club makes two people wait for each other at the last place.
      const [, joined] = await sql.transaction([
        sql`select id from clubs where id = ${club.id} for update`,
        sql`insert into members (club_id, reader_id) select ${club.id}, ${reader} where (select count(*) from members where club_id = ${club.id} and removed_at is null) < ${MOST_MEMBERS}::int on conflict do nothing returning id`,
      ])
      if (!joined[0]) throw new ApiError(409, 'full', `A club has at most ${MOST_MEMBERS} members.`)
      break
    }
    case 'claim': {
      member(); await needName(reader, body.myName)
      const [got] = await sql`update club_pages c set claimed_by = ${reader}, claimed_at = now(), page_id = case when claimed_by = ${reader} then page_id end
        where c.id = ${uuid(body.page)} and c.club_id = ${club.id} and not exists (select 1 from publications b where b.page_id = c.page_id)
          and (c.claimed_by is null or c.claimed_by = ${reader} or c.claimed_at < now() - interval '3 days') returning id`
      if (!got) throw new ApiError(409, 'taken', 'Someone else has just taken this page.')
      break
    }
    case 'release': { // your own claim. The host: any claim, and a finished page too. It leaves the book and stays its reader's
      member()
      await sql`update club_pages c set claimed_by = null, claimed_at = null, page_id = null where c.id = ${uuid(body.page)} and c.club_id = ${club.id}
        and (${club.isHost} or (c.claimed_by = ${reader} and not exists (select 1 from publications b where b.page_id = c.page_id)))`
      break
    }
    case 'remove': {
      host()
      const [gone] = await sql`update members set removed_at = now() where id = ${uuid(body.member)} and club_id = ${club.id} and reader_id <> ${reader} returning reader_id`
      // The old invitation stops working, because a new browser would look like a new person.
      if (gone) { await freeClaims(club, gone.reader_id); await sql`update clubs set invite = ${club.classroom ? classCode() : newId()} where id = ${club.id}` }
      break
    }
    case 'leave': {
      member()
      // A class ends when its teacher goes: a pupil must never see what the teacher saw.
      const [next] = club.isHost && !club.classroom ? await sql`select reader_id from members where club_id = ${club.id} and reader_id <> ${reader} and removed_at is null order by joined_at limit 1` : []
      await sql.transaction([
        sql`delete from members where club_id = ${club.id} and reader_id = ${reader}`,
        ...(next ? [sql`update clubs set host = ${next.reader_id} where id = ${club.id}`] : club.isHost ? [sql`update clubs set ended_at = coalesce(ended_at, now()) where id = ${club.id}`] : []),
      ])
      await freeClaims(club, reader)
      break
    }
    case 'rename': {
      host()
      const name = line(body.name, 60)
      if (name.length < 2) throw new ApiError(400, 'club_name', 'Give the club a name.')
      await sql`update clubs set name = ${name} where id = ${club.id}`
      break
    }
    case 'contest': host(); noClass(); await sql`update clubs set contest = ${body.contest === true} where id = ${club.id}`; break
    case 'vote': {
      member(); noClass()
      const { choices } = await nextFor(club, reader, await slotsOf(club.id, reader))
      if (!choices.some((c) => c.id === body.choice)) throw new ApiError(409, 'taken', 'Someone else has just taken this page.')
      await sql`insert into votes (club_id, reader_id, choice) values (${club.id}, ${reader}, ${body.choice}) on conflict (club_id, reader_id) do update set choice = excluded.choice, created_at = now()`
      break
    }
    case 'meet': { // a day and an hour in India, or nothing to cancel it
      host(); noClass()
      const at = body.at ? new Date(/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(body.at) ? `${body.at}:00+05:30` : NaN) : null
      if (at && !(+at > Date.now() && +at < Date.now() + 366 * 86_400_000)) throw new ApiError(400, 'meet', 'Choose a day and time within the next year.')
      await sql`update clubs set meets_at = ${at?.toISOString() ?? null} where id = ${club.id}`
      break
    }
    case 'list': host(); noClass(); await sql`update clubs set listed = ${body.listed === true} where id = ${club.id}`; break
    case 'end': host(); await sql`update clubs set ended_at = now() where id = ${club.id}`; break
    default: throw new ApiError(400, 'action', 'Unknown action.')
  }
  return view(publicId, reader)
})

/** Pages that are not finished go back to the shelf. Finished pages stay in the book: they are their reader's to delete. */
const freeClaims = (club: Club, reader: string) => db()`update club_pages c set claimed_by = null, claimed_at = null, page_id = null
  where c.club_id = ${club.id} and c.claimed_by = ${reader} and not exists (select 1 from publications b where b.page_id = c.page_id)`
