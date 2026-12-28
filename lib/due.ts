const DAY = 86_400_000
const MONTH = 25 * DAY

/**
 * The wait before a page is told again: twice as long as everything so far, so a page read today returns after
 * about 1, 3 and 9 days and once more after about a month. If less than half was remembered, it returns the next day.
 * A page still known after a month is finished with. The doubling is a simple rule, not a claim about the best spacing.
 */
export const wait = (read: Date, told: Date, share = 1) =>
  share < 0.5 ? DAY : +told - +read >= MONTH ? Infinity : Math.max(DAY, 2 * (+told - +read))
/** Whether a page should be said back again. `share` is how much of it was remembered last time, from 0 to 1. */
export const due = (read: Date, told: Date, share = 1, now = new Date()) => {
  const w = wait(read, told, share)
  return +now - +told >= (w === DAY ? 0.8 * DAY : w) // 0.8: tomorrow evening counts, even an hour earlier than today
}
