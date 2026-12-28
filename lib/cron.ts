import { timingSafeEqual } from 'node:crypto'

/** Vercel starts the daily jobs with CRON_SECRET. Nobody else may. */
export function fromVercel(req: Request) {
  const want = Buffer.from(`Bearer ${process.env.CRON_SECRET}`), got = Buffer.from(req.headers.get('authorization') ?? '')
  return !!process.env.CRON_SECRET && want.length === got.length && timingSafeEqual(want, got)
}
