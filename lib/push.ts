// One notification an evening, for readers who asked. Vercel starts it some time between 8 and 9 PM in India.
import { sendNotification } from 'web-push'
import { db } from './db.ts'
import { due } from './due.ts'
import { dictionary, isUi } from './i18n.ts'
import { fill } from './i18n-client.ts'
import { indiaDay } from './plan.ts'

/** The server posts to this address, so only the push services of browsers are allowed. */
export function pushService(address: unknown): address is string {
  if (typeof address !== 'string' || address.length > 1000 || !URL.canParse(address)) return false
  const u = new URL(address)
  return u.protocol === 'https:' && !u.port && !u.username && (['fcm.googleapis.com', 'updates.push.services.mozilla.com', 'web.push.apple.com'].includes(u.hostname) || /\.(push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)$/.test(u.hostname))
}
const key = (v: unknown, bytes: number) => typeof v === 'string' && /^[\w-]+=*$/.test(v) && Buffer.from(v, 'base64url').length === bytes
export const pushKeys = (k: unknown): k is { p256dh: string; auth: string } => { const o = (k ?? {}) as Record<string, unknown>; return key(o.p256dh, 65) && key(o.auth, 16) }

export async function remind(site: string, now = new Date()) {
  const sql = db(), today = indiaDay(now), out = { sent: 0, gone: 0, failed: 0 }
  const vapidDetails = { subject: site, publicKey: process.env.VAPID_PUBLIC_KEY!, privateKey: process.env.VAPID_PRIVATE_KEY! }
  // Taking the day first means that a second start of this job, even at the same moment, sends nothing twice.
  const list = await sql`update pushes u set sent_on = ${today} where (sent_on is null or sent_on < ${today})
    and not exists (select 1 from segments s join pages p on p.id = s.page_id where p.reader_id = u.reader_id and (s.created_at at time zone 'Asia/Kolkata')::date = ${today}::date) returning endpoint, reader_id, keys`
  const told = list.length ? await sql`select p.reader_id, p.id, coalesce(nullif(b.title, ''), p.book_title) as title, p.created_at, r.created_at as told_at, (select avg((x->>'covered')::boolean::int)::float from jsonb_array_elements(r.points) x) as share
    from pages p join recaps r on r.page_id = p.id left join publications b on b.page_id = p.id where p.reader_id = any(${[...new Set(list.map((u) => u.reader_id))]}) order by r.created_at` : []
  await Promise.all(list.map(async (u) => {
    const t = dictionary(isUi(u.keys.ui) ? u.keys.ui : 'en'), page = told.find((p) => p.reader_id === u.reader_id && p.title && due(new Date(p.created_at), new Date(p.told_at), p.share ?? 1, now))
    const body = page ? fill(t['remind.due'], { title: page.title }) : t['remind.body']
    try {
      await sendNotification({ endpoint: u.endpoint, keys: { p256dh: u.keys.p256dh, auth: u.keys.auth } }, JSON.stringify({ title: 'वाचन', body, url: page ? `/read/${page.id}/recall` : '/' }), { vapidDetails, TTL: 3 * 3600, timeout: 10_000 })
      out.sent++
    } catch (e) {
      const status = (e as { statusCode?: number }).statusCode
      if (status !== 404 && status !== 410) return void out.failed++
      await sql`delete from pushes where endpoint = ${u.endpoint}` // the browser no longer wants it
      out.gone++
    }
  }))
  return out
}
