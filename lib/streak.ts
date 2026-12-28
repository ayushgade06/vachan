/** Days read in a row, ending today or yesterday. `days` are different dates in India, such as '2026-12-28', newest first. */
export function streak(days: string[], now = new Date()): number {
  const no = (d: string) => Date.parse(d) / 86_400_000
  const today = no(now.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }))
  if (!days.length || no(days[0]) < today - 1) return 0
  let n = 1
  while (n < days.length && no(days[n]) === no(days[0]) - n) n++
  return n
}
