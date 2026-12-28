import { findClub, heardAll, slotsOf, talkOpen } from '@/lib/clubs'
import { db } from '@/lib/db'
import { ApiError } from '@/lib/errors'
import { line } from '@/lib/notes'
import { needName } from '@/lib/people'
import { route } from '@/lib/route'
import { currentReader } from '@/lib/session'

/** The page, its club and this reader's place in it. Everyone who is not a member is refused before anything is read. */
async function find(id: string) {
  const reader = await currentReader()
  const [c] = await db()`select c.public_id from club_pages p join clubs c on c.id = p.club_id where p.id = ${id}`
  const club = c && await findClub(c.public_id, reader)
  if (!club || !reader || !club.member) throw new ApiError(403, 'member', 'Only members can do this.')
  const slot = (await slotsOf(club.id, reader)).find((s) => s.id === id)!
  if (club.classroom) throw new ApiError(409, 'class', 'A class does not have this.')
  const mine = slot.page_reader === reader
  return { reader, club, slot, mine, open: talkOpen({ member: true, finished: !!slot.public_id, mine, heard: !!slot.heard_at }) }
}
const shut = () => new ApiError(403, 'closed', 'This opens when you have finished the page.')

async function thread({ reader, club, slot, mine, open }: Awaited<ReturnType<typeof find>>) {
  if (!open) return { open: false as const }
  const sql = db()
  const [comments, told] = await Promise.all([
    sql`select x.id, x.text, x.created_at, w.name, x.reader_id = ${reader} as mine from comments x left join people w on w.reader_id = x.reader_id where x.club_page_id = ${slot.id} and x.hidden_at is null order by x.created_at limit 200`,
    // The reader's own retelling is the recap of their page. Everyone else writes theirs here.
    sql`select r.text, w.name, p.reader_id = ${reader} as mine from recaps r join pages p on p.id = r.page_id left join people w on w.reader_id = p.reader_id where r.page_id = ${slot.page_id}
        union all select h.retelling, w.name, h.reader_id = ${reader} from heard h left join people w on w.reader_id = h.reader_id where h.club_page_id = ${slot.id} and h.retelling is not null`,
  ])
  const own = told.some((r) => r.mine)
  return { open: true as const, host: club.isHost, reader: mine, comments, told: own, retellings: own ? told : [] }
}

export const GET = route(async (_req, { id }) => Response.json(await thread(await find(id))))

/** start, heard: this listener began the page, and came to its end. say, retell, remove: the talk about it. */
export const POST = route(async (req, { id }) => {
  const at = await find(id), { reader, club, slot, open } = at, sql = db()
  const body = (await req.json().catch(() => null)) ?? {}
  if (body.action === 'start') {
    if (!slot.public_id) throw new ApiError(409, 'state', 'This page has not been read yet.')
    await sql`insert into heard (club_page_id, reader_id) values (${id}, ${reader}) on conflict (club_page_id, reader_id) do update set started_at = now() where heard.finished_at is null`
    return new Response(null, { status: 204 })
  }
  if (body.action === 'heard') {
    const [h] = await sql`select started_at from heard where club_page_id = ${id} and reader_id = ${reader}`
    if (!slot.public_id || !h || !heardAll(new Date(h.started_at), slot.seconds!)) throw shut()
    await sql`update heard set finished_at = coalesce(finished_at, now()) where club_page_id = ${id} and reader_id = ${reader}`
    return new Response(null, { status: 204 })
  }
  if (!open) throw shut()
  if (body.action === 'say') {
    const text = line(body.text, 500)
    if (!text) throw new ApiError(400, 'text', 'Write something first.')
    await needName(reader, body.myName)
    const [said] = await sql`insert into comments (club_page_id, reader_id, text) select ${id}, ${reader}, ${text} where (select count(*) from comments where reader_id = ${reader} and created_at > now() - interval '1 day') < 50 returning id`
    if (!said) throw new ApiError(429, 'many', 'That is enough for one day. Try again tomorrow.')
  } else if (body.action === 'retell') {
    const text = line(body.text, 500)
    if (text.length < 15) throw new ApiError(400, 'retell', 'Say what happened in a sentence or two.')
    await needName(reader, body.myName)
    await sql`insert into heard (club_page_id, reader_id, finished_at, retelling) values (${id}, ${reader}, now(), ${text}) on conflict (club_page_id, reader_id) do update set retelling = excluded.retelling`
  } else if (body.action === 'remove') {
    if (typeof body.comment !== 'string' || !/^[0-9a-f-]{36}$/.test(body.comment)) throw new ApiError(404, 'not_found', 'Not found.')
    await sql`delete from comments where id = ${body.comment} and club_page_id = ${id} and (reader_id = ${reader} or ${club.isHost})`
  } else throw new ApiError(400, 'action', 'Unknown action.')
  return Response.json(await thread(at))
})
