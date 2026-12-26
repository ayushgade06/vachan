import type { Verdict } from './sarvam.ts'

export type Mark = 'ok' | 'misread' | 'page_error' | 'unsure'

// Set on the FLEURS dev clips and checked on the held-out test clips (docs/accuracy.md):
// 23 of 23 spoken slips were judged 'misread' at 0.84 or more, and none 'variant'.
const VARIANT_AT = 0.5
const MISREAD_AT = 0.7

/** Section 17.4: only a confident "same word" is accepted silently. Nothing edits the page by itself. */
export function decide(verdict: Verdict, probability: number): Mark {
  if (verdict === 'variant') return probability >= VARIANT_AT ? 'ok' : 'unsure'
  if (verdict === 'page_error') return 'page_error'
  return probability >= MISREAD_AT ? 'misread' : 'unsure'
}
