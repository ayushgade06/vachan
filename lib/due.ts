const DAY = 86_400_000

/**
 * Whether a page should be said back again. The wait is twice as long as the last one, so a page
 * read today returns after about 1, 3 and 9 days. It needs only two dates, so nothing more is stored.
 */
export const due = (read: Date, told: Date, now = new Date()) =>
  +now - +told >= Math.max(0.8 * DAY, 2 * (+told - +read)) // 0.8: tomorrow evening counts, even an hour earlier than today
