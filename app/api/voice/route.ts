import { makeChallenge } from '@/lib/consent'
import { db } from '@/lib/db'
import { ApiError } from '@/lib/errors'
import { isLang } from '@/lib/languages'
import { forgetVoice } from '@/lib/repair'
import { route } from '@/lib/route'
import { currentReader, ensureReader } from '@/lib/session'

export const GET = route(async (req) => {
  const reader = await ensureReader()
  const lang = new URL(req.url).searchParams.get('language')
  const [v] = await db()`select delete_after from voices where reader_id = ${reader} and delete_after > now()`
  return Response.json({ allowed: !!v, expiresAt: v?.delete_after ?? null, challenge: isLang(lang) ? makeChallenge(reader, lang) : null })
})

export const DELETE = route(async () => {
  const reader = await currentReader()
  if (!reader) throw new ApiError(403, 'not_owner', 'There is no voice to delete.')
  await forgetVoice(reader)
  return new Response(null, { status: 204 })
})
