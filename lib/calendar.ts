import { due, wait } from './due.ts'

const DAY = 86_400_000
const stamp = (d: Date) => d.toISOString().replace(/[-:]|\.\d+/g, '')
const clean = (s: string) => s.replace(/[\\;,]/g, '\\$&').replace(/\s+/g, ' ').trim()
/** A line may hold 75 bytes; the rest goes on the next line after a space. */
function fold(line: string): string {
  let out = '', size = 0
  for (const c of line) {
    const n = new TextEncoder().encode(c).length
    if (size + n > 74) { out += '\r\n '; size = 1 }
    out += c; size += n
  }
  return out
}

/** The next days to say a page back, three at most, at 8 PM in India. None when the page is finished with. */
export function returns(read: Date, told: Date, share = 1): Date[] {
  const days: Date[] = []
  for (let last = told; days.length < 3; last = days.at(-1)!, share = 1) {
    const pause = wait(read, last, share)
    if (pause === Infinity) break
    const next = new Date(+last + pause)
    const evening = new Date(`${next.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })}T20:00:00+05:30`)
    days.push(due(read, last, share, evening) ? evening : new Date(+evening + DAY)) // never before the app itself asks
  }
  return days
}
/** An .ics file that any calendar opens. Vachan sends no reminders itself. */
export const calendar = (days: Date[], title: string, link: string, dailyUntil?: Date) => [
  'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Vachan//EN',
  ...days.flatMap((d) => [
    'BEGIN:VEVENT', `UID:${stamp(d)}-${link.replace(/\W+/g, '-')}`, `DTSTAMP:${stamp(new Date())}`, `DTSTART:${stamp(d)}`, 'DURATION:PT10M', ...(dailyUntil ? [`RRULE:FREQ=DAILY;UNTIL=${stamp(dailyUntil)}`] : []),
    `SUMMARY:${clean(title)}`, `URL:${link}`, `DESCRIPTION:${clean(link)}`, 'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${clean(title)}`, 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT',
  ]),
  'END:VCALENDAR', '',
].map(fold).join('\r\n')
