// The New Year reading fortnight. Clubs read against the calendar; no person is ever ranked.
import { db } from './db.ts'
import type { Lang } from './languages.ts'
import { indiaDay } from './plan.ts'

export const FROM = '2026-12-28', TO = '2027-01-10', A_DAY = 3
export const running = (now = new Date()) => { const d = indiaDay(now); return d >= FROM && d <= TO }

/** What one member did for a club on one day in India: pages finished, and pages told back for the first time. */
export type Day = { club: string; member: string; day: string; pages: number; told: number }
/** One point for each. Three a day count for each member, so nobody has to read through the night. */
export function score(days: Day[]) {
  const clubs = new Map<string, { pages: number; told: number; points: number }>()
  for (const d of days) {
    if (d.day < FROM || d.day > TO) continue
    const c = clubs.get(d.club) ?? { pages: 0, told: 0, points: 0 }, pages = Math.min(A_DAY, d.pages), told = Math.min(A_DAY, d.told)
    clubs.set(d.club, { pages: c.pages + pages, told: c.told + told, points: c.points + pages + told })
  }
  return clubs
}

/** Every club that joined, or one. A page read only by a computer does not count; one with repaired sentences does. */
export async function table(only: string | null = null) {
  const sql = db()
  const [clubs, days] = await Promise.all([
    sql`select id, public_id, name, title, language from clubs where contest and not example and not classroom and hidden_at is null and (${only}::uuid is null or id = ${only}::uuid)`,
    sql`with done as (
        select s.club_id, p.reader_id, b.created_at as finished, (select min(t.created_at) from tellings t where t.page_id = p.id and t.points @> '[true]') as told
        from club_pages s join clubs c on c.id = s.club_id and c.contest and not c.example and not c.classroom join pages p on p.id = s.page_id join publications b on b.page_id = p.id
        where not b.synthetic and (${only}::uuid is null or c.id = ${only}::uuid)
      ), marks as (select club_id, reader_id, finished as at, 1 as page, 0 as told from done union all select club_id, reader_id, told, 0, 1 from done where told is not null)
      select club_id as club, reader_id as member, to_char(at at time zone 'Asia/Kolkata', 'YYYY-MM-DD') as day, sum(page)::int as pages, sum(told)::int as told from marks group by 1, 2, 3`,
  ])
  const points = score(days as Day[])
  return clubs.map((c) => ({ id: c.public_id as string, name: c.name as string, title: c.title as string, language: c.language as Lang, ...(points.get(c.id) ?? { pages: 0, told: 0, points: 0 }) }))
    .filter((c) => only || c.points > 0) // a name alone is not worth a place in public
    .sort((a, b) => b.points - a.points || a.name.localeCompare(b.name))
}
