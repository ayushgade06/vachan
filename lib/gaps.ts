// Two lines of the page with a word missing. Made from the page itself, without a model.
import type { Lang } from './languages.ts'
import { displayWords, norm, uncheckable } from './text.ts'

export type Gap = { before: string; after: string; word: string; options: string[] }
const bare = (w: string) => w.replace(/^[\p{P}\p{S}]+|[\p{P}\p{S}]+$/gu, '')

/** `turn` is how often the page was told back, so each return asks about other lines. */
export function gaps(sentences: string[], lang: Lang, turn = 0): Gap[] {
  const words = sentences.map(displayWords), times = new Map<string, number>()
  for (const w of words.flat()) times.set(norm(w, lang), (times.get(norm(w, lang)) ?? 0) + 1)
  const size = (w: string) => [...norm(w, lang)].length
  // Only a word that stands once on the page, so the answer is never a matter of opinion.
  const good = (w: string) => size(w) >= 4 && times.get(norm(w, lang)) === 1 && !uncheckable(w, lang) && !/[\s-]/.test(bare(w))
  const found = words.flatMap((ws) => {
    if (ws.length < 5 || ws.length > 24) return []
    const at = ws.reduce((best, w, i) => (good(w) && (best < 0 || size(w) > size(ws[best])) ? i : best), -1)
    return at < 0 ? [] : [{ ws, at }]
  })
  const all = [...new Set(words.flat().filter(good).map(bare))]
  if (all.length < 3) return []
  const start = (turn * 2) % Math.max(1, found.length)
  return [...found.slice(start), ...found.slice(0, start)].slice(0, 2).map(({ ws, at }, k) => {
    const word = bare(ws[at]), here = new Set(ws.map(bare))
    const others = all.filter((w) => !here.has(w)).sort((a, b) => Math.abs(size(a) - size(word)) - Math.abs(size(b) - size(word))).slice(0, 2)
    const options = [...others]
    options.splice((turn + k * 2 + size(word)) % 3, 0, word)
    const [head, tail] = ws[at].split(word)
    return { before: [...ws.slice(0, at), head].join(' '), after: `${tail} ${ws.slice(at + 1).join(' ')}`.trimEnd(), word, options }
  }).filter((g) => g.options.length === 3)
}
