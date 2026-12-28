import { timingSafeEqual } from 'node:crypto'
import { db } from '@/lib/db'
import { keepRecording, remove, waiting } from '@/lib/files'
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
    with old as (select id from pages p where status <> 'published' and created_at < now() - interval '30 days' and not exists (select 1 from publications b where b.page_id = p.id))
    select image_key as k from pages where id in (select id from old) and image_key is not null
    union select audio_key from segments where page_id in (select id from old)
    union select audio_key from recaps where page_id in (select id from old)
    union select c->>'key' from takes t join sentences s on s.id = t.sentence_id, jsonb_array_elements(t.clips) c where s.page_id in (select id from old)`
  await sql`delete from pages p where status <> 'published' and created_at < now() - interval '30 days' and not exists (select 1 from publications b where b.page_id = p.id)` // a published page opened again for a fix is kept
  await sql`delete from usage where created_at < now() - interval '7 days'`
  await remove(files.map((f) => f.k))
  // Recordings whose move to file storage failed.
  const left = await sql`select audio_key from segments where audio is not null and created_at < now() - interval '1 hour' limit 200`
  for (const { audio_key } of left) { const bytes = await waiting(audio_key); if (bytes) await keepRecording(audio_key, bytes).catch(() => {}) }
  return Response.json({ voices: gone.filter((g) => g.status === 'fulfilled').length, failed: gone.filter((g) => g.status === 'rejected').length, files: files.length })
}
