import { ApiError } from '@/lib/errors'
import { insightsFor } from '@/lib/insights'
import { meterFor } from '@/lib/limits'
import { keptNotes, line } from '@/lib/notes'
import { ownPage } from '@/lib/pages'
import { publishPage } from '@/lib/publish'
import { forgetVoice } from '@/lib/repair'
import { publicId, route } from '@/lib/route'

export const maxDuration = 300

/** A suggested title for the page. The reader can change it. */
export const GET = route(async (_req, { id }) => {
  const { page, sentences, reader } = await ownPage(id)
  const { title } = await insightsFor(page, sentences, meterFor(reader)).catch(() => ({ title: '' }))
  return Response.json({ title: title || page.book_title || sentences[0]?.text.slice(0, 40) || '' })
})

export const POST = route(async (req, { id }) => {
  const full = await ownPage(id)
  if (full.page.status !== 'reading') throw new ApiError(409, 'state', 'This page is already published.')
  const body = await req.json().catch(() => ({}))
  const title = line(body.title, 100)
  if (!title) throw new ApiError(400, 'title', 'Give the page a title.')
  const result = await publishPage(full, { title, reader: line(body.readerName, 60), synthetic: false, listed: body.listed === true,
    // Only what the reader saw and sent back is published.
    picture: full.page.picture ? line(body.picture, 400) : '', words: keptNotes(body.words, full.page.words ?? [], full.sentences.map((s) => s.text).join(' ')),
    publicId: publicId() }, meterFor(full.reader))
  // The copied voice has done its job. It is deleted now, and the daily job would catch it if this failed.
  const voiceDeleted = await forgetVoice(full.reader).catch(() => false)
  return Response.json({ ...result, voiceDeleted }, { status: 201 })
})
