import { createHmac, timingSafeEqual } from 'node:crypto'
import { cookies } from 'next/headers.js'

const NAME = 'vachan_reader'

export function sign(value: string): string {
  const secret = process.env.COOKIE_SECRET
  if (!secret || secret.length < 32) throw new Error('COOKIE_SECRET must be at least 32 characters')
  return `${value}.${createHmac('sha256', secret).update(value).digest('base64url')}`
}
export function unsign(signed: string | undefined): string | null {
  const cut = signed?.lastIndexOf('.') ?? -1
  if (!signed || cut < 1) return null
  const value = signed.slice(0, cut)
  const a = Buffer.from(signed), b = Buffer.from(sign(value))
  return a.length === b.length && timingSafeEqual(a, b) ? value : null
}

/** The current reader, or null. Safe in server components. */
export const currentReader = async () => unsign((await cookies()).get(NAME)?.value)

/** Makes this browser that reader. Route handlers only. */
export const setReader = async (id: string) => { (await cookies()).set(NAME, sign(id), { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 60 * 60 * 24 * 365 }) }
export const forgetReader = async () => { (await cookies()).delete(NAME) }

/** The current reader, creating an anonymous one if needed. Route handlers only. */
export async function ensureReader(): Promise<string> {
  const known = await currentReader()
  if (known) return known
  const id = crypto.randomUUID()
  await setReader(id)
  return id
}
