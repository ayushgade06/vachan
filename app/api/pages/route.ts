import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import parts from '@/lib/parts.json'
import samples from '@/lib/samples.json'
import scans from '@/lib/scans.json'
import { placeFor, take } from '@/lib/places'
import { db } from '@/lib/db'
import { ApiError } from '@/lib/errors'
import { remove, save } from '@/lib/files'
import { sniff } from '@/lib/intake'
import { isLang, type Lang } from '@/lib/languages'
import { meterFor } from '@/lib/limits'
import { publication } from '@/lib/listen'
import { route } from '@/lib/route'
import { parsePage } from '@/lib/sarvam'
import { ensureReader } from '@/lib/session'
import { displayWords, splitSentences } from '@/lib/text'

const RIGHTS = ['public-domain', 'open-licence', 'own-work']
const clean = (v: unknown, max = 160) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '')

export const POST = route(async (req) => {
  const reader = await ensureReader()
  const sql = db()
  const isForm = req.headers.get('content-type')?.startsWith('multipart/form-data')
  const form = isForm ? await req.formData() : null
  const body: Record<string, unknown> = form ? Object.fromEntries(form) : ((await req.json().catch(() => null)) ?? {})

  // A page may continue another page by the same reader. Its recap then opens this one.
  let previous: string | null = null
  if (typeof body.previousId === 'string' && /^[0-9a-f-]{36}$/.test(body.previousId)) {
    const [p] = await sql`select id from pages where id = ${body.previousId} and reader_id = ${reader}`
    previous = p?.id ?? null
  }

  // A page can be read for a club or for someone who asked. The claim is checked here, and the page is tied to it once it exists.
  const place = await placeFor(body, reader)
  if (place?.pageId) return Response.json({ pageId: place.pageId, status: 'reading' })
  if (place?.sample) body.sampleId = place.sample

  // "I read this page aloud. Now you." The friend gets the same text as a page of their own.
  const turn = typeof body.turnOf === 'string' ? await publication(body.turnOf) : null
  if (body.turnOf && !turn) throw new ApiError(404, 'not_found', 'This page is no longer shared.')

  /** A scene: the computer's lines are read already, and the reader's own are open. */
  const insertPart = async (p: (typeof parts)[number]) => {
    const list = p.lines.map((l, position) => ({ position, paragraph: l.paragraph, text: l.text, speaker: l.who, given: 'key' in l && l.key ? { key: l.key, secs: l.secs } : null, reading: 'key' in l && l.key ? displayWords(l.text).map(() => ({ st: 'ok' })) : [] }))
    const [row] = await sql`
      with p as (
        insert into pages (reader_id, previous_id, sample_id, book_title, author, language, source_url, rights_basis, status, turn_of)
        values (${reader}, null, ${p.id}, ${p.title}, ${p.author}, ${p.lang}, ${p.sourceUrl}, 'public-domain', 'reading', ${turn?.id ?? null}) returning id
      ), s as (
        insert into sentences (page_id, position, paragraph, text, original_text, speaker, given, reading)
        select p.id, x.position, x.paragraph, x.text, x.text, x.speaker, x.given, x.reading from p, jsonb_to_recordset(${JSON.stringify(list)}::jsonb) as x(position int, paragraph int, text text, speaker text, given jsonb, reading jsonb)
      ) select id from p`
    return Response.json({ pageId: row.id, status: 'reading' }, { status: 201 })
  }
  const insertText = async (text: string, page: { sample: string | null; title: string; author: string; lang: Lang; source: string | null; rights: string; status: string }) => {
    const list = text.split(/\n+/).flatMap((para, p) => splitSentences(para).map((t) => ({ text: t, paragraph: p }))).map((s, position) => ({ ...s, position }))
    if (!list.length) throw new ApiError(400, 'text', 'There are no words to read in that text.')
    const [row] = await sql`
      with p as (
        insert into pages (reader_id, previous_id, sample_id, book_title, author, language, source_url, rights_basis, status, turn_of)
        values (${reader}, ${previous}, ${page.sample}, ${page.title}, ${page.author}, ${page.lang}, ${page.source}, ${page.rights}, ${page.status}, ${turn?.id ?? null}) returning id
      ), s as (
        insert into sentences (page_id, position, paragraph, text, original_text)
        select p.id, x.position, x.paragraph, x.text, x.text from p, jsonb_to_recordset(${JSON.stringify(list)}::jsonb) as x(position int, paragraph int, text text)
      ) select id from p`
    if (place) await take(place, row.id, reader)
    return Response.json({ pageId: row.id, status: page.status }, { status: 201 })
  }

  const source = turn ? (await sql`select sample_id, rights_basis from pages where id = ${turn.page_id}`)[0] : null
  const part = parts.find((x) => x.id === (source?.sample_id ?? body.sampleId))
  if (part && !place) return insertPart(part)
  if (turn) {
    const p = source!
    const rows = await sql`select paragraph, string_agg(text, ' ' order by position) as text from sentences where page_id = ${turn.page_id} group by paragraph order by paragraph`
    return insertText(rows.map((r) => r.text).join('\n'), { sample: p.sample_id, title: turn.book_title, author: turn.author, lang: turn.language, source: turn.source_url, rights: p.rights_basis, status: 'reading' })
  }
  if (body.sampleId) {
    const s = samples.find((x) => x.id === body.sampleId)
    if (!s) throw new ApiError(404, 'not_found', 'That sample does not exist.')
    return insertText(s.text, { sample: s.id, title: s.title, author: s.author, lang: s.lang as Lang, source: s.sourceUrl, rights: 'public-domain', status: 'reading' })
  }

  const scan = scans.find((x) => x.id === body.scanId)
  const lang = scan ? scan.lang : place?.language ?? body.language
  if (!isLang(lang)) throw new ApiError(400, 'language', 'Choose the language of the page.')
  const rights = scan ? 'public-domain' : body.rightsBasis
  if (typeof rights !== 'string' || !RIGHTS.includes(rights)) throw new ApiError(400, 'rights', 'Confirm that this page may be shared.')
  const title = scan?.title ?? (clean(body.title) || place?.title || ''), author = scan?.author ?? (clean(body.author, 80) || place?.author || '')

  if (typeof body.text === 'string' && !scan) {
    if (body.text.length > 6000) throw new ApiError(413, 'too_large', 'That is more than a page. Paste up to 6,000 characters.')
    return insertText(body.text, { sample: null, title, author, lang, source: null, rights, status: 'reading' })
  }

  let bytes: Uint8Array<ArrayBuffer>
  if (scan) bytes = new Uint8Array(await readFile(join(process.cwd(), 'public', 'scans', `${scan.id}.jpg`)))
  else {
    const file = body.file
    if (!(file instanceof File)) throw new ApiError(400, 'file', 'Choose a photo or PDF of the page.')
    if (file.size > 4 * 1024 * 1024) throw new ApiError(413, 'too_large', 'That file is over 4 MB. Take a smaller photo.')
    bytes = new Uint8Array(await file.arrayBuffer())
  }
  const kind = sniff(bytes)
  if (!kind) throw new ApiError(400, 'file', 'That file is not a JPEG, PNG or PDF.')

  const [key, job] = await Promise.allSettled([save('photos', bytes, kind.type, kind.ext), parsePage(bytes, `page.${kind.ext}`, kind.type, lang, meterFor(reader))])
  if (job.status === 'rejected' || key.status === 'rejected') {
    if (key.status === 'fulfilled') await remove([key.value])
    throw job.status === 'rejected' ? job.reason : (key as PromiseRejectedResult).reason
  }
  const [row] = await sql`
    insert into pages (reader_id, previous_id, sample_id, book_title, author, language, source_url, rights_basis, image_key, image_type, parse_job_id, status)
    values (${reader}, ${previous}, ${scan ? `scan-${scan.id}` : null}, ${title}, ${author}, ${lang}, ${scan?.sourceUrl ?? null}, ${rights}, ${key.value}, ${kind.type}, ${job.value}, 'parsing')
    returning id`
  if (place) await take(place, row.id, reader)
  return Response.json({ pageId: row.id, status: 'parsing' }, { status: 201 })
})
