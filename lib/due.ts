const DAY = 86_400_000

/** The wait before the next retelling: twice as long as everything so far. */
export const gap = (read: Date, told: Date) => 2 * (+told - +read)
/**
 * Whether a page should be said back again. The wait is twice as long as the last one, so a page
 * read today returns after about 1, 3 and 9 days. It needs only two dates, so nothing more is stored.
 */
export const due = (read: Date, told: Date, now = new Date()) =>
  +now - +told >= Math.max(0.8 * DAY, gap(read, told)) // 0.8: tomorrow evening counts, even an hour earlier than today
