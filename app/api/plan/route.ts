import { db } from '@/lib/db'
import { ApiError } from '@/lib/errors'
import { cleanPlan } from '@/lib/plan'
import { route } from '@/lib/route'
import { ensureReader } from '@/lib/session'

/** The reader's own plan: a book, a last day, an hour, and what comes before it. */
export const PUT = route(async (req) => {
  const plan = cleanPlan(await req.json().catch(() => null))
  if (!plan) throw new ApiError(400, 'plan', 'Give a book, a day within a year, and a time.')
  const reader = await ensureReader()
  await db()`insert into people (reader_id, plan) values (${reader}, ${JSON.stringify(plan)}::jsonb) on conflict (reader_id) do update set plan = excluded.plan`
  return Response.json(plan)
})
export const DELETE = route(async () => {
  await db()`update people set plan = null where reader_id = ${await ensureReader()}`
  return new Response(null, { status: 204 })
})
