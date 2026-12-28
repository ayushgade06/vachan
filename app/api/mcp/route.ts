import { answer } from '@/lib/connector'
import { ApiError } from '@/lib/errors'
import { route } from '@/lib/route'

/** Vachan's connector for Sarvam Cowork. No sign-in and no session; there is no GET, so a client that asks for a stream gets 405. */
export const POST = route(async (req) => {
  const body = await req.text()
  if (body.length > 32_000) throw new ApiError(413, 'too_large', 'That request is too large.')
  let msg: unknown
  try { msg = JSON.parse(body) } catch { return Response.json({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }, { status: 400 }) }
  const out = await answer(msg, new URL(req.url).origin)
  return out ? Response.json(out) : new Response(null, { status: 202 })
})
