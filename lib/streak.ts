export const REST = 2 // days in a calendar month that may pass without reading

export type Habit = { row: number; total: number; rested: number; today: boolean }
/**
 * Days read in a row, ending today or before. Up to two days a month without reading are bridged by themselves.
 * They are not counted as read. `days` are different dates in India, such as '2026-12-28', in any order.
 */
export function streak(days: string[], now = new Date()): Habit {
  const no = (d: string) => Date.parse(d) / 86_400_000, month = (n: number) => new Date(n * 86_400_000).toISOString().slice(0, 7)
  const read = new Set(days.map(no)), today = no(now.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }))
  const used: Record<string, number> = {}
  let row = 0, rested = 0, resting: number[] = []
  for (let n = read.has(today) ? today : today - 1; ; n--) { // today is not over yet, so it costs nothing
    if (read.has(n)) {
      row++
      rested += resting.filter((r) => month(r) === month(today)).length
      resting = []
    } else {
      used[month(n)] = (used[month(n)] ?? 0) + 1
      if (used[month(n)] > REST) break
      resting.push(n)
    }
  }
  return { row, total: read.size, rested, today: read.has(today) }
}
