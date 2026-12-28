// Clubs: a few people read one book aloud together. The rules are here, apart from the database, so they can be tested.
import { db } from './db.ts'
import type { Lang } from './languages.ts'
import samples from './samples.json' with { type: 'json' }
import { splitSentences } from './text.ts'

export const HOLD = 3 * 86_400_000
export const MOST_MEMBERS = 15, MOST_PAGES = 40

export type State = 'free' | 'claimed' | 'reading' | 'finished'
type Slot = { claimed_by: string | null; claimed_at: string | Date | null; page_id: string | null; public_id: string | null }
/** A claim lasts three days. After that anyone may take the page, even one that was begun. A finished page is never free. */
export const stateOf = (p: Slot, now = Date.now()): State =>
  p.public_id ? 'finished' : !p.claimed_by || !p.claimed_at || now - +new Date(p.claimed_at) >= HOLD ? 'free' : p.page_id ? 'reading' : 'claimed'

/** The talk about a page opens to a member who has finished it: read it aloud, or heard it to the end. */
export const talkOpen = (who: { member: boolean; finished: boolean; mine: boolean; heard: boolean }) => who.member && who.finished && (who.mine || who.heard)
/** Hearing a page takes time. At the fastest speed it takes half of its length. */
export const heardAll = (startedAt: Date, seconds: number, now = new Date()) => +now - +startedAt >= (seconds / 2) * 1000 - 1000

export async function findClub(publicId: string, reader: string | null) {
  if (!/^[\w-]{10,40}$/.test(publicId)) return null
  const [c] = await db()`select c.*, exists (select 1 from members m where m.club_id = c.id and m.reader_id = ${reader} and m.removed_at is null) as member,
    exists (select 1 from members m where m.club_id = c.id and m.reader_id = ${reader} and m.removed_at is not null) as removed
    from clubs c where c.public_id = ${publicId}`
  return c ? { ...c, isHost: !!reader && c.host === reader } as Club : null
}
export type Club = {
  id: string; public_id: string; invite: string; host: string; name: string; language: Lang; title: string; author: string; example: boolean; listed: boolean; contest: boolean; classroom: boolean
  ends_on: string | null; meets_at: string | null; ended_at: string | null; hidden_at: string | null; created_at: string; member: boolean; removed: boolean; isHost: boolean
}

export async function slotsOf(clubId: string, reader: string | null) {
  return await db()`select c.*, w.name as claimer, p.reader_id as page_reader, p.status, b.id as publication_id, b.public_id, b.title as page_title, b.reader_name, b.synthetic, b.seconds,
      h.finished_at as heard_at, (select count(*)::int from comments x where x.club_page_id = c.id and x.hidden_at is null) as talk
    from club_pages c left join pages p on p.id = c.page_id left join publications b on b.page_id = p.id left join people w on w.reader_id = c.claimed_by
      left join heard h on h.club_page_id = c.id and h.reader_id = ${reader}
    where c.club_id = ${clubId} order by c.position` as (Slot & {
      id: string; position: number; sample_id: string | null; title: string; claimer: string | null; page_reader: string | null; status: string | null; publication_id: string | null
      page_title: string | null; reader_name: string | null; synthetic: boolean | null; seconds: number | null; heard_at: string | null; talk: number })[]
}
const opening = (sampleId: string | null) => { const s = samples.find((x) => x.id === sampleId); return s ? splitSentences(s.text)[0].slice(0, 70) : '' }

/** What this visitor may see. Names of members, and who holds which page, are for members. */
export async function clubView(club: Club, reader: string | null) {
  const [slots, people] = await Promise.all([slotsOf(club.id, reader), db()`
    select m.id, m.reader_id, w.name, exists (select 1 from club_pages c join pages p on p.id = c.page_id and p.reader_id = m.reader_id join segments s on s.page_id = p.id where c.club_id = m.club_id and s.created_at > now() - interval '7 days') as week
    from members m left join people w on w.reader_id = m.reader_id where m.club_id = ${club.id} and m.removed_at is null order by m.joined_at`])
  const inside = club.member
  const pages = slots.map((s) => {
    const state = stateOf(s), mine = !!reader && (state === 'finished' ? s.page_reader === reader : state !== 'free' && s.claimed_by === reader)
    return {
      id: s.id, n: s.position + 1, first: s.title || opening(s.sample_id) || s.page_title || '', sampleId: s.sample_id, state, mine, pageId: mine ? s.page_id : null, publicId: s.public_id,
      by: state === 'finished' ? (inside && s.claimer) || s.reader_name || null : inside && state !== 'free' ? s.claimer : null, synthetic: !!s.synthetic, seconds: s.seconds ?? 0,
      open: talkOpen({ member: inside, finished: state === 'finished', mine: s.page_reader === reader, heard: !!s.heard_at }), talk: inside ? s.talk : 0,
    }
  })
  return {
    id: club.public_id, name: club.name, title: club.title, author: club.author, language: club.language, example: club.example, ended: !!club.ended_at, listed: club.listed, host: club.isHost, member: inside, removed: club.removed,
    invite: inside && !club.ended_at ? club.invite : null, count: people.length, pages,
    members: inside ? people.map((m) => ({ id: m.id as string, name: (m.name as string) || '', me: m.reader_id === reader, host: m.reader_id === club.host, week: m.week as boolean })) : [],
    finished: pages.filter((p) => p.state === 'finished').length, minutes: Math.round(pages.reduce((n, p) => n + p.seconds, 0) / 60),
  }
}
export type ClubView = Awaited<ReturnType<typeof clubView>>

/** Sample books with their pages, for starting a club. */
export const sampleBooks = () => {
  const books = new Map<string, { id: string; title: string; author: string; language: Lang; pages: string[] }>()
  for (const s of samples) {
    const key = `${s.lang} ${s.title}`
    if (!books.has(key)) books.set(key, { id: s.id, title: s.title, author: s.author, language: s.lang as Lang, pages: [] })
    books.get(key)!.pages.push(s.id)
  }
  return [...books.values()]
}
