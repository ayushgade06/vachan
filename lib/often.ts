import { createHmac } from 'node:crypto'
import { db } from './db.ts'
import { ApiError } from './errors.ts'

const hide = (s: string) => createHmac('sha256', process.env.COOKIE_SECRET!).update(s).digest('base64url').slice(0, 24)
/** The visitor's network, unreadable. On Vercel this header cannot be chosen by the visitor. Null on one's own computer. */
export function network(req: Request): string | null {
  const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim()
  return !ip || ip === '::1' || ip.endsWith('127.0.0.1') ? null : `net:${hide(ip.includes('.') ? ip : ip.split(':').slice(0, 4).join(':'))}`
}
export const address = (email: string) => `mail:${hide(email)}`

/** Refuses the call after `most` in `hours`. Counted beside the daily spending, and deleted with it after seven days. */
export async function notTooOften(who: string | null, what: string, most: number, hours: number) {
  if (!who) return
  const [ok] = await db()`insert into usage (reader_id, service, paise, state) select ${who}, ${what}, 0, 'settled'
    where (select count(*) from usage where reader_id = ${who} and service = ${what} and created_at > now() - make_interval(hours => ${hours}::int)) < ${most}::int returning id`
  if (!ok) throw new ApiError(429, 'many', 'That is enough for one day. Try again tomorrow.')
}
