// Two witnesses, first half: line up what was heard with what is printed.
// Pure functions, no network. All costs are in "words".

import { isFiller, norm, sameButForLength, uncheckable } from './text.ts'
import type { Lang } from './languages.ts'

export type Heard = { text: string; start: number | null; end: number | null }
export type Match = {
  page: number // index in the page words
  state: 'ok' | 'differs' | 'skipped'
  from: number // heard range, inclusive; -1 when skipped
  to: number
}
export type Extra = { heard: number; before: number } // an unprinted word, and the page word it precedes
export type Alignment = { matches: Match[]; extras: Extra[]; cursor: number; offPage: boolean }

const GAP = 0.7
const BACK = 5
const AHEAD = 60
const ON_PAGE = 0.4
const EXTRA = 0.75 // slightly dearer than a skip, so 'skip then match' beats 'unexplained word'

export function editDistance(a: string, b: string): number {
  if (a === b) return 0
  const s = [...a], t = [...b]
  if (!s.length || !t.length) return 1
  let row = t.map((_, j) => j + 1)
  for (let i = 0; i < s.length; i++) {
    let diag = i, left = i + 1
    row = row.map((up, j) => {
      const v = Math.min(up + 1, left + 1, diag + (s[i] === t[j] ? 0 : 1))
      diag = up
      left = v
      return v
    })
  }
  return row.at(-1)! / Math.max(s.length, t.length)
}

type Step = { cost: number; pi: number; pj: number }

/**
 * Global in the heard words, local in the page: every heard word is explained,
 * and the page is free before the first and after the last matched word.
 * `sentenceStart` lets a reader go back to the beginning of the sentence they were in.
 */
export function align(
  pageWords: string[], heard: Heard[], cursor: number, lang: Lang,
  opts: { sentenceStart?: number; only?: [number, number] } = {},
): Alignment {
  const lo = opts.only?.[0] ?? Math.max(0, Math.min(cursor - BACK, opts.sentenceStart ?? cursor))
  const hi = opts.only?.[1] ?? Math.min(pageWords.length, cursor + AHEAD)
  const P = pageWords.slice(lo, hi).map((w) => norm(w, lang))
  const H = heard.map((h) => norm(h.text, lang))
  const at = opts.only ? 0 : cursor - lo
  const none: Alignment = { matches: [], extras: [], cursor, offPage: true }
  if (!H.length || !P.length) return none

  // Starting away from the cursor costs a little, so common words do not cause jumps.
  const startCost = (j: number) =>
    j >= at ? Math.min((j - at) * 0.35, 3) : Math.min(0.1 + (at - j) * 0.03, 1)

  const T: Step[][] = [P.concat('').map((_, j) => ({ cost: startCost(j), pi: -1, pj: -1 }))]
  for (let i = 1; i <= H.length; i++) {
    const row: Step[] = []
    for (let j = 0; j <= P.length; j++) {
      const options: Step[] = []
      const add = (pi: number, pj: number, c: number) => options.push({ cost: T[pi][pj].cost + c, pi, pj })
      // Diagonal first: on a tie the latest reading of a repeated phrase wins.
      if (j) add(i - 1, j - 1, editDistance(H[i - 1], P[j - 1]))
      // Compounds must match exactly once joined; a looser rule would hide short skipped words.
      if (j > 1 && H[i - 1] === P[j - 2] + P[j - 1]) add(i - 1, j - 2, 0.05)
      if (j && i > 1 && H[i - 2] + H[i - 1] === P[j - 1]) add(i - 2, j - 1, 0.05)
      if (j) options.push({ cost: row[j - 1].cost + GAP, pi: i, pj: j - 1 })
      add(i - 1, j, isFiller(H[i - 1]) ? 0.1 : EXTRA)
      row.push(options.reduce((a, b) => (b.cost < a.cost - 1e-9 ? b : a)))
    }
    T.push(row)
  }

  let j = T[H.length].reduce((best, s, k, r) => (s.cost < r[best].cost - 1e-9 ? k : best), 0)
  let i = H.length
  const matches: Match[] = []
  const extras: Extra[] = []
  while (i > 0) {
    const { pi, pj } = T[i][j]
    if (pi === i) matches.push({ page: lo + pj, state: 'skipped', from: -1, to: -1 })
    else if (pj === j) extras.push({ heard: pi, before: lo + j })
    else {
      const h = H.slice(pi, i).join(''), p = P.slice(pj, j).join('')
      const same = h === p || sameButForLength(h, p)
      for (let k = j - 1; k >= pj; k--) matches.push({ page: lo + k, state: same ? 'ok' : 'differs', from: pi, to: i - 1 })
    }
    i = pi
    j = pj
  }
  matches.reverse()
  extras.reverse()
  // A skip at the very edge of what was heard is not evidence of anything yet.
  while (matches.at(-1)?.state === 'skipped') matches.pop()
  while (matches[0]?.state === 'skipped') matches.shift()

  const close = matches.filter((m) => m.state === 'ok' ||
    (m.state === 'differs' && editDistance(H.slice(m.from, m.to + 1).join(''), P[m.page - lo]) <= 0.34)).length
  if (!matches.length || close / H.length < ON_PAGE) return none

  // Numerals and foreign-script words cannot be judged by ear, so they never earn a mark.
  const blind = (k: number) => uncheckable(pageWords[k], lang)
  for (const m of matches) if (m.state === 'differs' && blind(m.page)) m.state = 'ok'

  // Words jumped over between the cursor and where this reading began were skipped.
  if (!opts.only) for (let k = matches[0].page - 1; k >= cursor; k--) matches.unshift({ page: k, state: 'skipped', from: -1, to: -1 })
  else {
    for (let k = matches[0].page - 1; k >= lo; k--) matches.unshift({ page: k, state: 'skipped', from: -1, to: -1 })
    for (let k = matches.at(-1)!.page + 1; k < hi; k++) matches.push({ page: k, state: 'skipped', from: -1, to: -1 })
  }

  return {
    matches,
    extras: extras.filter((e) => !isFiller(H[e.heard]) && !isRepeat(H, e.heard, P) &&
      ![e.before - 2, e.before - 1, e.before, e.before + 1].some((k) => k >= 0 && k < pageWords.length && blind(k))),
    cursor: Math.max(cursor, matches.at(-1)!.page + 1),
    offPage: false,
  }
}

/** A restart ("the old, the old man") says a nearby word twice; a false start says part of it. */
function isRepeat(H: string[], k: number, P: string[]): boolean {
  const w = H[k]
  return H.some((h, i) => i !== k && Math.abs(i - k) <= 6 && P.includes(h) && (h === w || (i > k && i - k <= 2 && w.length > 1 && h.startsWith(w))))
}
