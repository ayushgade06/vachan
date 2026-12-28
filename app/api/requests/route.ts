import { db } from '@/lib/db'
import { ApiError } from '@/lib/errors'
import { network, notTooOften } from '@/lib/often'
import { requestsFor, wish } from '@/lib/requests'
import { route } from '@/lib/route'
import { currentReader, ensureReader } from '@/lib/session'

export const GET = route(async () => Response.json(await requestsFor(await currentReader())))

/** Asks for a page. Who asked is not shown to anyone but the reader who takes it. */
export const POST = route(async (req) => {
  const reader = await ensureReader(), w = wish(await req.json().catch(() => null))
  if (!w) throw new ApiError(400, 'book_title', 'Give the title of the book.')
  await notTooOften(network(req), 'asked', 10, 24)
  const [made] = await db()`insert into requests (reader_id, title, author, language, detail) select ${reader}, ${w.title}, ${w.author}, ${w.language}, ${w.detail}
    where (select count(*) from requests where reader_id = ${reader} and created_at > now() - interval '1 day') < 5 returning id`
  if (!made) throw new ApiError(429, 'many', 'That is enough for one day. Try again tomorrow.')
  return Response.json(await requestsFor(reader), { status: 201 })
})
