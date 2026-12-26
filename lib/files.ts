import { del, get, put } from '@vercel/blob'

/** Private storage. Names are random, and nothing is ever served without a check in our own routes. */
export const newKey = (folder: string, ext: string) => `${folder}/${crypto.randomUUID()}.${ext}`
export const store = (key: string, bytes: Uint8Array<ArrayBuffer>, type: string) =>
  put(key, new Blob([bytes], { type }), { access: 'private', contentType: type, addRandomSuffix: false, allowOverwrite: true })
export async function save(folder: string, bytes: Uint8Array<ArrayBuffer>, type: string, ext: string): Promise<string> {
  const key = newKey(folder, ext)
  await store(key, bytes, type)
  return key
}

export async function load(key: string): Promise<Uint8Array<ArrayBuffer>> {
  const r = await get(key, { access: 'private' })
  if (!r?.stream) throw new Error('File not found')
  return new Uint8Array(await new Response(r.stream as ReadableStream).arrayBuffer())
}

export const remove = async (keys: (string | null | undefined)[]) => {
  const list = keys.filter((k): k is string => !!k)
  if (list.length) await del(list)
}

/** Sends a whole file or the byte range a media element asked for. Safari will not play audio without ranges. */
export function send(req: Request, bytes: Uint8Array<ArrayBuffer>, type: string, headers: Record<string, string> = {}) {
  const base = { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Cache-Control': 'private, max-age=300', 'X-Content-Type-Options': 'nosniff', ...headers }
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get('range') ?? '')
  if (!m || (!m[1] && !m[2])) return new Response(bytes, { headers: { ...base, 'Content-Length': String(bytes.length) } })
  const start = m[1] ? Number(m[1]) : Math.max(0, bytes.length - Number(m[2]))
  const end = m[1] && m[2] ? Math.min(Number(m[2]), bytes.length - 1) : bytes.length - 1
  if (start > end) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${bytes.length}` } })
  return new Response(bytes.slice(start, end + 1), {
    status: 206,
    headers: { ...base, 'Content-Length': String(end - start + 1), 'Content-Range': `bytes ${start}-${end}/${bytes.length}` },
  })
}
