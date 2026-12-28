import { db } from '@/lib/db'
import { classCode, MOST_PAGES, sampleBooks } from '@/lib/clubs'
import { ApiError } from '@/lib/errors'
import { isLang } from '@/lib/languages'
import { line } from '@/lib/notes'
import { needName } from '@/lib/people'
import { publicId, route } from '@/lib/route'
import { ensureReader } from '@/lib/session'

/** Starts a club: from a sample book, or with a title and a number of pages of your own. */
export const POST = route(async (req) => {
  const reader = await ensureReader()
  const body = (await req.json().catch(() => null)) ?? {}
  const name = line(body.name, 60)
  if (name.length < 2) throw new ApiError(400, 'club_name', 'Give the club a name.')
  const book = sampleBooks().find((b) => b.id === body.book)
  const title = book?.title ?? line(body.title, 120), language = book?.language ?? body.language, count = book ? book.pages.length : Number(body.pages)
  if (!title) throw new ApiError(400, 'book_title', 'Give the title of the book.')
  if (!isLang(language)) throw new ApiError(400, 'language', 'Choose the language of the book.')
  if (!Number.isInteger(count) || count < 1 || count > MOST_PAGES) throw new ApiError(400, 'pages', `A club reads 1 to ${MOST_PAGES} pages.`)
  await needName(reader, body.myName)
  const sql = db(), id = publicId()
  const [made] = await sql`
    with c as (
      insert into clubs (public_id, invite, classroom, host, name, language, title, author)
      select ${id}, ${body.classroom ? classCode() : publicId()}, ${!!body.classroom}, ${reader}, ${name}, ${language}, ${title}, ${book?.author ?? line(body.author, 80)}
      where (select count(*) from clubs where host = ${reader} and created_at > now() - interval '1 day') < 10 returning id
    ), m as (insert into members (club_id, reader_id) select id, ${reader} from c),
    p as (insert into club_pages (club_id, position, sample_id) select c.id, x.position, x.sample from c, jsonb_to_recordset(${JSON.stringify(Array.from({ length: count }, (_, position) => ({ position, sample: book?.pages[position] ?? null })))}::jsonb) as x(position int, sample text))
    select id from c`
  if (!made) throw new ApiError(429, 'many', 'That is enough for one day. Try again tomorrow.')
  return Response.json({ id }, { status: 201 })
})
