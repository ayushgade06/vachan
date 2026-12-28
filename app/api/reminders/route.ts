import { db } from '@/lib/db'
import { ApiError } from '@/lib/errors'
import { isUi } from '@/lib/i18n'
import { pushKeys, pushService } from '@/lib/push'
import { route } from '@/lib/route'
import { currentReader, ensureReader } from '@/lib/session'

/** The reader asked for the evening reminder on this device. Five devices at most. */
export const POST = route(async (req) => {
  const { endpoint, keys, ui } = (await req.json().catch(() => null)) ?? {}
  if (!pushService(endpoint) || !pushKeys(keys)) throw new ApiError(400, 'push', "This browser's notification service is not supported.")
  const reader = await ensureReader(), sql = db()
  await sql.transaction([
    sql`insert into pushes (endpoint, reader_id, keys) values (${endpoint}, ${reader}, ${JSON.stringify({ p256dh: keys.p256dh, auth: keys.auth, ui: isUi(ui) ? ui : 'en' })}::jsonb) on conflict (endpoint) do update set reader_id = excluded.reader_id, keys = excluded.keys`,
    sql`delete from pushes where reader_id = ${reader} and endpoint not in (select endpoint from pushes where reader_id = ${reader} order by created_at desc limit 5)`,
  ])
  return new Response(null, { status: 204 })
})
export const DELETE = route(async (req) => {
  const { endpoint } = (await req.json().catch(() => null)) ?? {}
  if (typeof endpoint === 'string') await db()`delete from pushes where endpoint = ${endpoint} and reader_id = ${await currentReader()}`
  return new Response(null, { status: 204 })
})
