// What to read next: how long a page is, how hard it is, and what the reader's own last page suggests.
import { displayWords, splitSentences } from './text.ts'

export type Last = { hard: number; words: number; marks: number }
export type Choice = { id: string; n: number | null; text: string | null }

export const minutes = (text: string) => Math.max(1, Math.round(displayWords(text).length / 90))
/** Longer sentences and longer words make a page harder. ponytail: length only; rare words are not counted, add a word list if this misleads. */
export function hard(text: string) {
  const words = displayWords(text), sentences = splitSentences(text).length || 1
  return words.length ? words.length / sentences + (2 * words.reduce((n, w) => n + [...w.replace(/\p{M}|\p{P}/gu, '')].length, 0)) / words.length : 0
}
const NEAR = 1 // a difference this small is not worth a word

/** One line of why beside each page of the book. */
export const why = (choice: Choice, first: boolean, last: Last | null) => {
  const gap = last && choice.text ? hard(choice.text) - last.hard : 0
  return first ? 'next' as const : gap < -NEAR ? 'easier' as const : gap > NEAR ? 'harder' as const : 'missing' as const
}
/** Many words to fix: the easiest page. Almost none: the hardest. In between, or nothing to choose from: no advice. */
export function suggest(last: Last | null, choices: Choice[]): { id: string; tip: 'easier' | 'harder' } | null {
  if (!last?.words) return null
  const share = last.marks / last.words, tip = share >= 0.08 ? 'easier' : share <= 0.02 ? 'harder' : null
  const known = choices.filter((c) => c.text).map((c) => ({ id: c.id, gap: hard(c.text!) - last.hard })).sort((a, b) => a.gap - b.gap)
  const best = tip === 'easier' ? known[0] : known.at(-1)
  return tip && best && (tip === 'easier' ? best.gap < -NEAR : best.gap > NEAR) ? { id: best.id, tip } : null
}

type Points = { why?: { question: string }; points: { quote: string }[] } | null
export type Question = { n: number; question?: string; quote?: string }
/** Up to three questions for a club's evening, from what is already stored: different pages first, "why" before "what". */
export function questions(pages: { n: number; insights: Points }[]): Question[] {
  const each = pages.map(({ n, insights: i }) => [...(i?.why ? [{ n, question: i.why.question }] : []), ...(i?.points ?? []).map((p) => ({ n, quote: p.quote }))])
  const out: Question[] = []
  for (let k = 0; out.length < 3 && each.some((q) => q.length > k); k++) for (const q of each) if (q[k] && out.length < 3) out.push(q[k])
  return out.sort((a, b) => a.n - b.n)
}
