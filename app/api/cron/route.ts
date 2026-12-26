import { timingSafeEqual } from 'node:crypto'
import { db } from '@/lib/db'
import { remove } from '@/lib/files'
import { forgetVoice } from '@/lib/repair'

export const maxDuration = 300

/** Daily: delete copied voices after 24 hours, and unpublished pages after 30 days. Vercel calls it with CRON_SECRET. */
export async function GET(req: Request) {
  const want = Buffer.from(`Bearer ${process.env.CRON_SECRET}`), got = Buffer.from(req.headers.get('authorization') ?? '')
  if (!process.env.CRON_SECRET || want.length !== got.length || !timingSafeEqual(want, got)) return new Response(null, { status: 401 })
  const sql = db()
  const voices = await sql`select reader_id from voices where delete_after < now()`
  const gone = await Promise.allSettled(voices.map((v) => forgetVoice(v.reader_id)))
  const files = await sql`
    with old as (select id from pages where status <> 'published' and created_at < now() - interval '30 days')
    select image_key as k from pages where id in (select id from old) and image_key is not null
    union select audio_key from segments where page_id in (select id from old)
    union select audio_key from recaps where page_id in (select id from old)
    union select c->>'key' from takes t join sentences s on s.id = t.sentence_id, jsonb_array_elements(t.clips) c where s.page_id in (select id from old)`
  await sql`delete from pages where status <> 'published' and created_at < now() - interval '30 days'`
  await sql`delete from usage where created_at < now() - interval '7 days'`
  await remove(files.map((f) => f.k))
  return Response.json({ voices: gone.filter((g) => g.status === 'fulfilled').length, failed: gone.filter((g) => g.status === 'rejected').length, files: files.length })
}
