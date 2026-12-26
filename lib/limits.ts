import { db } from './db.ts'
import { ApiError } from './errors.ts'
import type { Meter } from './sarvam.ts'

const perReader = () => Number(process.env.DAILY_READER_PAISE || 1500)
const total = () => Number(process.env.DAILY_TOTAL_PAISE || 15000)

/**
 * Books the cost before a call. The lock makes parallel requests queue,
 * so two calls at the limit cannot both pass. A failed call is taken off again.
 */
export const meterFor = (reader: string): Meter => async (service, paise, call) => {
  if (!paise) return call()
  const sql = db()
  const [, rows] = await sql.transaction([
    sql`select pg_advisory_xact_lock(7201)`,
    sql`insert into usage (reader_id, service, paise, state)
        select ${reader}, ${service}, ${paise}::int, 'settled'
        where (select coalesce(sum(paise), 0) from usage where created_at > now() - interval '1 day') + ${paise}::int <= ${total()}::int
          and (select coalesce(sum(paise), 0) from usage where reader_id = ${reader} and created_at > now() - interval '1 day') + ${paise}::int <= ${perReader()}::int
        returning id`,
  ])
  const id = rows[0]?.id
  if (!id) throw new ApiError(429, 'limit', "Today's reading limit is reached. It opens again within a day. The finished sample still plays.")
  try {
    return await call()
  } catch (e) {
    await sql`delete from usage where id = ${id}`
    throw e
  }
}

/** Extras may use the first third of a day's money. The rest is kept for reading and publishing. */
export async function spare(reader: string): Promise<boolean> {
  const [u] = await db()`select coalesce(sum(paise), 0)::int as everyone, coalesce(sum(paise) filter (where reader_id = ${reader}), 0)::int as mine
    from usage where created_at > now() - interval '1 day'`
  return u.everyone < total() / 3 && u.mine < perReader() / 2
}
