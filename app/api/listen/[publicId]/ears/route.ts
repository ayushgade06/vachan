import { db } from '@/lib/db'
import { ApiError } from '@/lib/errors'
import { publication } from '@/lib/listen'
import { route } from '@/lib/route'
import { ensureReader } from '@/lib/session'

/** A second pair of ears: {sentence: n} marks one sentence as wrong, {} says the whole page was heard and is right. */
export const POST = route(async (req, { publicId }) => {
  const p = await publication(publicId), listener = await ensureReader()
  if (!p) throw new ApiError(404, 'not_found', 'This page is no longer shared.')
  if (p.synthetic || p.reader_id === listener) throw new ApiError(409, 'own', 'Someone other than the reader has to check this page.')
  const { sentence = null } = (await req.json().catch(() => null)) ?? {}
  if (sentence !== null && !(Number.isInteger(sentence) && sentence >= 0 && sentence < p.timeline.length)) throw new ApiError(400, 'sentence', 'Choose a sentence of this page.')
  const [ok] = await db()`insert into ears (publication_id, reader_id, sentence) select ${p.id}, ${listener}, ${sentence}::int
    where (select count(*) from ears where publication_id = ${p.id} and created_at > now() - interval '1 day') < 40
    on conflict (publication_id, reader_id, (coalesce(sentence, -1))) do update set settled_at = null, created_at = now() returning id`
  if (!ok) throw new ApiError(429, 'many', 'That is enough for one day. Try again tomorrow.')
  return new Response(null, { status: 204 })
})
