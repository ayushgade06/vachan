import { db } from '@/lib/db'
import { ApiError } from '@/lib/errors'
import { load, remove, send } from '@/lib/files'
import { route } from '@/lib/route'
import { currentReader } from '@/lib/session'

async function ownNote(id: string) {
  const reader = await currentReader()
  const [n] = await db()`select n.audio_key from notes n join publications b on b.id = n.publication_id join pages p on p.id = b.page_id where n.id = ${id} and p.reader_id = ${reader}`
  if (!n) throw new ApiError(404, 'not_found', 'This note does not exist.')
  return n.audio_key as string
}
export const GET = route(async (req, { id }) => send(req, await load(await ownNote(id)), 'audio/mpeg'))
export const DELETE = route(async (_req, { id }) => {
  const key = await ownNote(id)
  await db()`delete from notes where id = ${id}`
  await remove([key])
  return new Response(null, { status: 204 })
})
