import assert from 'node:assert/strict'
import test from 'node:test'
import { running, score } from '../lib/contest.ts'
import type { TimelineItem } from '../lib/db.ts'
import { against, badges, pace } from '../lib/me.ts'
import { minutes, questions, suggest, why } from '../lib/next.ts'
import { pushKeys, pushService } from '../lib/push.ts'

const day = (club: string, member: string, d: string, pages: number, told = 0) => ({ club, member, day: d, pages, told })
test('a club scores a point for each page and each page told back, three a day for each member', () => {
  const s = score([day('a', 'x', '2026-12-28', 5, 1), day('a', 'x', '2026-12-29', 1), day('a', 'y', '2026-12-28', 2, 4), day('b', 'z', '2027-01-10', 1)])
  assert.deepEqual(s.get('a'), { pages: 6, told: 4, points: 10 })
  assert.deepEqual(s.get('b'), { pages: 1, told: 0, points: 1 })
})
test('nothing before or after the fortnight counts, by the calendar in India', () => {
  assert.equal(score([day('a', 'x', '2026-12-27', 3), day('a', 'x', '2027-01-11', 3)]).size, 0)
  assert.deepEqual(['2026-12-27T18:29:59Z', '2026-12-27T18:30:00Z', '2027-01-10T18:29:59Z', '2027-01-10T18:30:00Z'].map((d) => running(new Date(d))), [false, true, true, false])
})

const easy = { id: 'easy', n: 3, text: 'वह घर गया। वह सो गया। दिन बीता।' }, tough = { id: 'tough', n: 4, text: 'प्रगल्भता अभिव्यक्ति स्वातंत्र्य परिस्थिति व्यक्तित्व सहानुभूति अनिश्चितता विचित्रता परोपकारिता आत्मविश्वास।' }
test('a page with many marks suggests an easier one, a smooth page a harder one, and otherwise nothing is said', () => {
  const last = (marks: number) => ({ hard: 12, words: 100, marks })
  assert.deepEqual(suggest(last(12), [tough, easy]), { id: 'easy', tip: 'easier' })
  assert.deepEqual(suggest(last(0), [easy, tough]), { id: 'tough', tip: 'harder' })
  assert.equal(suggest(last(5), [easy, tough]), null)
  assert.equal(suggest(last(12), [tough]), null) // the only page left is harder: no false promise
  assert.equal(suggest(null, [easy, tough]), null)
  assert.deepEqual([why(easy, true, last(0)), why(easy, false, last(0)), why(tough, false, last(0)), why({ ...easy, text: null }, false, last(0))], ['next', 'easier', 'harder', 'missing'])
  assert.deepEqual([minutes('एक'), minutes('एक '.repeat(270))], [1, 3])
})
test('three questions come from different pages first', () => {
  const page = (n: number, w: string | null, ...quotes: string[]) => ({ n, insights: { ...(w && { why: { question: w } }), points: quotes.map((quote) => ({ quote })) } })
  assert.deepEqual(questions([page(1, 'why?', 'a', 'b'), page(2, null, 'c')]), [{ n: 1, question: 'why?' }, { n: 1, quote: 'a' }, { n: 2, quote: 'c' }])
  assert.deepEqual(questions([{ n: 1, insights: null }]), [])
})

const item = (id: string, start: number, end: number, more = {}) => ({ id, text: '', start, end, repaired: false, paragraph: 0, ...more }) as TimelineItem
test('pace counts only the reader’s own voice, and is set beside their own past', () => {
  assert.equal(pace([item('a', 0, 30), item('b', 30, 90, { repaired: true }), item('c', 90, 200, { computer: true })], { a: 50, b: 99, c: 99 }), 100)
  assert.equal(pace([item('a', 0, 5)], { a: 10 }), null)
  assert.deepEqual([against([]), against([90, null]), against([90, 80, 100])], [null, { now: 90, before: null }, { now: 90, before: 90 }])
})
test('a badge needs the thing itself', () => {
  const none = { pages: 0, heard: 0, languages: 0, samples: [], answered: false, clubBook: false }, books = [['h1', 'h2'], ['b1']]
  assert.ok(Object.values(badges(none, books)).every((b) => !b))
  assert.equal(badges({ ...none, samples: ['b1', 'h1'] }, books).book, false) // a book of one page is not a book finished
  assert.equal(badges({ ...none, samples: ['h2', 'h1'] }, books).book, true)
  assert.deepEqual([badges({ ...none, languages: 2 }, books).languages, badges({ ...none, languages: 3 }, books).languages], [false, true])
})
test('a reminder goes only to the push service of a browser', () => {
  for (const ok of ['https://fcm.googleapis.com/fcm/send/abc', 'https://updates.push.services.mozilla.com/wpush/v2/x', 'https://web.push.apple.com/Q', 'https://wns2-pn1p.notify.windows.com/w/?token=x']) assert.ok(pushService(ok), ok)
  for (const no of ['http://fcm.googleapis.com/x', 'https://fcm.googleapis.com:8080/x', 'https://fcm.googleapis.com.evil.test/x', 'https://evil.test/?.push.apple.com', 'https://evilpush.apple.com.test/', 'https://a@web.push.apple.com/', 'https://169.254.169.254/', 'https://localhost/', '', null]) assert.ok(!pushService(no), String(no))
  assert.ok(pushKeys({ p256dh: Buffer.alloc(65).toString('base64url'), auth: Buffer.alloc(16).toString('base64url') }))
  assert.ok(!pushKeys({ p256dh: 'x', auth: 'y' }))
})
