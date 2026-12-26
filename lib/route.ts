import { ApiError } from './errors.ts'
import { SarvamError } from './sarvam.ts'

type Ctx = { params: Promise<Record<string, string>> }

/** Wraps a handler so every failure leaves as {error: {code, message, retryable}} with nothing internal in it. */
export const route = (fn: (req: Request, params: Record<string, string>) => Promise<Response>) => async (req: Request, ctx: Ctx) => {
  try {
    const origin = req.headers.get('origin') // cookies are SameSite=Lax; this also covers same-site subdomains
    if (req.method !== 'GET' && origin && new URL(origin).host !== req.headers.get('host')) throw new ApiError(403, 'origin', 'This request came from another site.')
    const params = (await ctx.params) ?? {} // absent on routes without a parameter
    for (const [k, v] of Object.entries(params)) if (k !== 'publicId' && !/^[0-9a-f-]{36}$/.test(v)) throw new ApiError(404, 'not_found', 'Not found.')
    return await fn(req, params)
  } catch (e) {
    return fail(e)
  }
}

export function fail(e: unknown): Response {
  let err: ApiError
  if (e instanceof ApiError) err = e
  else if (e instanceof SarvamError) {
    err = e.status === 402
      ? new ApiError(429, 'limit', "Today's reading limit is reached. The finished sample still plays.")
      : new ApiError(502, 'sarvam', 'The speech service did not answer. Your recording is safe. Try again.', e.status !== 400 && e.status !== 422)
  } else {
    console.error(e instanceof Error ? `${e.name}: ${e.message}` : 'Unknown error')
    err = new ApiError(500, 'server', 'Something went wrong on our side. Try again.', true)
  }
  return Response.json({ error: { code: err.code, message: err.message, retryable: err.retryable } }, { status: err.status })
}

export const publicId = () => Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString('base64url')

/** Reads an uploaded WAV and refuses anything that is not one, or is too long. */
export async function wavFrom(form: FormData, max: number) {
  const { level, readWav, seconds } = await import('./wav.ts')
  const f = form.get('audio')
  if (!(f instanceof File)) throw new ApiError(400, 'audio', 'No recording was sent.')
  if (f.size > 4_300_000) throw new ApiError(413, 'too_large', 'That recording is too long. Read a shorter part.')
  const bytes = new Uint8Array(await f.arrayBuffer())
  try {
    const pcm = readWav(bytes)
    const secs = seconds(pcm)
    if (secs < 0.2 || secs > max) throw new ApiError(400, 'audio', `A recording must be between a moment and ${max} seconds long.`)
    // Recognition invents a word when it is given silence. The quietest of 163 real recordings measured 39; a muted microphone is near 0.
    if (level(pcm) < 20) throw new ApiError(422, 'silent', 'Nothing was heard. Check your microphone and try again.')
    return { bytes, pcm, secs }
  } catch (e) {
    if (e instanceof ApiError) throw e
    throw new ApiError(400, 'audio', 'That recording could not be read.')
  }
}
