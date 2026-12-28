import { cookies } from 'next/headers'
import { auth, canSignIn } from '@/lib/auth'
import { db } from '@/lib/db'
import { ApiError } from '@/lib/errors'
import { address, network, notTooOften } from '@/lib/often'
import { forgetPerson, hasAnything, merge } from '@/lib/people'
import { route } from '@/lib/route'
import { currentReader, ensureReader, forgetReader, setReader } from '@/lib/session'

const off = () => { if (!canSignIn()) throw new ApiError(503, 'code_unsent', 'Signing in is not available now.') }
const mail = (v: unknown) => {
  const email = typeof v === 'string' ? v.trim().toLowerCase() : ''
  if (email.length > 200 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ApiError(400, 'email', 'Write a full email address.')
  return email
}

/** Sends a six-digit code. */
export const POST = route(async (req) => {
  off()
  const email = mail((await req.json().catch(() => null))?.email), reader = await ensureReader(), sql = db()
  await notTooOften(network(req), 'codes', 10, 24)
  await notTooOften(address(email), 'codes', 5, 24)
  // The shared sender allows few emails, so nobody may use them all up. The count lives with the other daily limits.
  const [ok] = await sql`insert into usage (reader_id, service, paise, state) select ${reader}, 'code', 0, 'settled'
    where (select count(*) from usage where service = 'code' and reader_id = ${reader} and created_at > now() - interval '1 day') < 5
      and (select count(*) from usage where service = 'code' and created_at > now() - interval '1 hour') < 30 returning id`
  const { error } = ok ? await auth().emailOtp.sendVerificationOtp({ email, type: 'sign-in' }) : { error: true }
  if (error) throw new ApiError(503, 'code_unsent', 'The code could not be sent now. You can go on without signing in.')
  return new Response(null, { status: 204 })
})

/**
 * {email, code} signs in. If the account already has a shelf and this browser has pages of its own, the answer is {ask: true},
 * and {keep: true | false} finishes it. Only a session that Neon confirms can do either.
 */
export const PUT = route(async (req) => {
  off()
  const body = (await req.json().catch(() => null)) ?? {}
  let user: string | undefined
  if (typeof body.keep === 'boolean') user = (await auth().getSession()).data?.user?.id
  else {
    const { data, error } = await auth().signIn.emailOtp({ email: mail(body.email), otp: String(body.code ?? '').replace(/\D/g, '').slice(0, 8) })
    if (!error) user = data?.user?.id
  }
  if (!user) throw new ApiError(400, 'code', 'That code is not right, or it is too old. Ask for a new one.')

  const sql = db(), here = await ensureReader()
  const [account] = await sql`select reader_id from people where user_id = ${user}`
  const [me] = await sql`select user_id from people where reader_id = ${here}`
  if (!account) {
    // First sign-in: this browser's reader becomes the account. If it already belongs to another account, a new reader does.
    const reader = me?.user_id ? crypto.randomUUID() : here
    await sql`insert into people (reader_id, user_id) values (${reader}, ${user}) on conflict (reader_id) do update set user_id = excluded.user_id where people.user_id is null`
    await setReader(reader)
  } else if (account.reader_id !== here) {
    if (!me?.user_id && (await hasAnything(here))) {
      if (typeof body.keep !== 'boolean') return Response.json({ ask: true })
      if (body.keep) await merge(here, account.reader_id)
    }
    await setReader(account.reader_id)
  }
  return Response.json({ ok: true })
})

/** Signs out. With ?forever, deletes the person and everything they made. */
export const DELETE = route(async (req) => {
  if (new URL(req.url).searchParams.has('forever')) {
    const reader = await currentReader()
    if (reader) await forgetPerson(reader)
  }
  if (canSignIn()) await auth().signOut().catch(() => {})
  await forgetReader()
  // The session is gone at Neon. Its cookies go too, even if Neon did not answer.
  const jar = await cookies()
  for (const c of jar.getAll()) if (/neon-?auth|better-auth/i.test(c.name)) jar.delete({ name: c.name, path: '/', secure: true })
  return new Response(null, { status: 204 })
})
