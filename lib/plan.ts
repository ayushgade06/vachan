// "Finish Idgah by 31 January. After dinner, at 20:30, I read."
export type Plan = { title: string; by: string; at: string; after: string }

export const indiaDay = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
const day = (s: string) => Date.parse(s) / 86_400_000
export function cleanPlan(v: unknown, now = new Date()): Plan | null {
  const o = (v ?? {}) as Record<string, unknown>, text = (x: unknown, max: number) => (typeof x === 'string' ? x.replace(/[\p{C}\s]+/gu, ' ').trim().slice(0, max) : '')
  const p = { title: text(o.title, 120), by: text(o.by, 10), at: text(o.at, 5), after: text(o.after, 40) }
  const left = /^\d{4}-\d\d-\d\d$/.test(p.by) ? evenings(p.by, now) : 0
  return p.title && /^([01]\d|2[0-3]):[0-5]\d$/.test(p.at) && left >= 1 && left <= 366 && indiaDay(new Date(`${p.by}T12:00:00+05:30`)) === p.by ? p : null
}
/** Evenings from today to the last day, both counted. Nothing below zero. */
export const evenings = (by: string, now = new Date()) => { const n = day(by) - day(indiaDay(now)) + 1; return n > 0 ? n : 0 }
/** The next time the plan's hour comes, and the last. */
export const hours = (p: Plan, now = new Date()) => {
  const at = (d: string) => new Date(`${d}T${p.at}:00+05:30`), today = at(indiaDay(now))
  return { first: +today > +now ? today : new Date(+today + 86_400_000), last: at(p.by) }
}
/** Days that feel like a beginning. */
export function fresh(now = new Date()): 'newYear' | 'monday' | null {
  const d = indiaDay(now)
  return d.endsWith('-01-01') ? 'newYear' : new Date(`${d}T00:00:00Z`).getUTCDay() === 1 ? 'monday' : null
}
