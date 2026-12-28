import { fromVercel } from '@/lib/cron'
import { remind } from '@/lib/push'

export const maxDuration = 300

/** Daily, some time from 8 to 9 PM in India: the reminder for readers who asked and have not read today. */
export async function GET(req: Request) {
  if (!fromVercel(req)) return new Response(null, { status: 401 })
  if (!process.env.VAPID_PRIVATE_KEY) return Response.json({ off: true })
  return Response.json(await remind(new URL(req.url).origin.replace(/^http:/, 'https:')))
}
