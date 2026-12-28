import { cookies } from 'next/headers'
import { db } from '@/lib/db'
import { publication } from '@/lib/listen'
import { route } from '@/lib/route'
import { currentReader } from '@/lib/session'

/** Counts a page as heard, once per visitor per day. What a visitor heard today is written only in their own cookie. */
export const POST = route(async (_req, { publicId }) => {
  const p = await publication(publicId), jar = await cookies(), today = new Date().toISOString().slice(0, 10)
  const [day, list = ''] = (jar.get('vachan_heard')?.value ?? '').split('.'), ids = day === today ? list.split('~').filter(Boolean) : []
  if (p && !p.synthetic && !ids.includes(publicId) && (await currentReader()) !== p.reader_id) {
    await db()`update publications set listens = listens + 1 where id = ${p.id}`
    jar.set('vachan_heard', `${today}.${[...ids, publicId].slice(-60).join('~')}`, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/api/listen', maxAge: 86_400 })
  }
  return new Response(null, { status: 204 })
})
