import type { Lang } from './languages.ts'

// --- Sentences and words -----------------------------------------------------

const CLOSERS = `"'”’»)\\]`
const SENTENCE = new RegExp(`[^।॥.?!]*(?:[।॥.?!]+[${CLOSERS}]*|$)`, 'gu')

/** Splits a paragraph into sentences on danda, full stop, question and exclamation marks. */
export function splitSentences(text: string): string[] {
  const out: string[] = []
  for (const line of text.normalize('NFC').split(/\n+/)) {
    let held = ''
    for (const [piece] of line.replace(/\s+/g, ' ').matchAll(SENTENCE)) {
      held += piece
      // "डॉ." / "वि. स." / "3.5": a full stop after a very short token is not an ending.
      const last = held.trim().split(' ').at(-1) ?? ''
      const short = /\.$/.test(last) && [...segment(last.slice(0, -1))].length <= 1
      const nextIsGlued = /[.]$/.test(piece) && /^\S/.test(line.slice(line.indexOf(piece) + piece.length))
      if (short || (nextIsGlued && /\d\.$/.test(piece))) continue
      if (norm(held)) out.push(held.trim())
      else if (out.length && held.trim()) out[out.length - 1] += ' ' + held.trim()
      held = ''
    }
    if (norm(held)) out.push(held.trim())
  }
  return out
}

const segmenter = new Intl.Segmenter('und', { granularity: 'grapheme' })
function* segment(s: string) {
  for (const g of segmenter.segment(s)) yield g.segment
}

/** Display words of a sentence. Dashes glue in print but not in speech, so they split. */
export function displayWords(text: string): string[] {
  const parts = text.split(/\s+|(?<=[—–…])(?=[^\s"'”’])/u).filter(Boolean)
  const out: string[] = []
  for (const p of parts) {
    if (norm(p) || !out.length) out.push(p)
    else out[out.length - 1] += ' ' + p // stand-alone punctuation rides with the word before it
  }
  if (out.length > 1 && !norm(out[0])) out.splice(0, 2, `${out[0]} ${out[1]}`)
  return out
}

// --- Folding -----------------------------------------------------------------
// Two spellings of the same spoken word must compare equal. Rules are data.

// The Brahmic blocks share a layout, so one rule on block offsets covers many scripts.
const BLOCKS: Record<string, number> = {
  hi: 0x900, mr: 0x900, bn: 0x980, pa: 0xa00, gu: 0xa80, od: 0xb00, te: 0xc00, kn: 0xc80,
}
const ch = String.fromCodePoint
const SHARED = Object.values(BLOCKS).map((b): [RegExp, string] => [
  // homorganic nasal + virama + consonant, or chandrabindu → anusvara: हिन्दी = हिंदी, चाँद = चांद
  new RegExp(`[${ch(b + 0x19)}${ch(b + 0x1e)}${ch(b + 0x23)}${ch(b + 0x28)}${ch(b + 0x2e)}]${ch(b + 0x4d)}(?=[${ch(b + 0x15)}-${ch(b + 0x2d)}])|${ch(b + 0x01)}`, 'gu'),
  ch(b + 0x02),
])

const FOLDS: Record<string, [RegExp, string][]> = {
  hi: [
    [/[़ः]/gu, ''],
    [/(?<=.)यी/gu, 'ई'], [/(?<=.)ये/gu, 'ए'], [/(?<=.)यें/gu, 'एं'], // आयी = आई, गये = गए
    [/ऑ/gu, 'ओ'], [/ॉ/gu, 'ो'],
  ],
  mr: [
    [/[़ः]/gu, ''],
    [/ं$/u, ''], // older print: केलें = केले, नाहीं = नाही
    [/(?<=..ा)ं(?=त$)/u, ''], // older print: शेतांत = शेतात. Speech does not tell them apart either.
    // Found when a first-time reader got 14 marks on one old page (docs/log.md, 27 December).
    [/(?<=ाय)ा(?=च[ािीेो]?$)/u, ''], // older print: करायाचें = करायचे
    [/^ह्य(?=ा)/u, 'य'], // two spellings of one word: ह्या = या, ह्यांना = यांना
    [/हह(?=[िी]$)/u, 'ह'], // आग्रहहि is spoken like आग्रही
    [/^([नगधपठज]ा)ं(?=व)/u, '$1'], [/(?<=गा)ं(?=वकर$)/u, ''], // older print: नांव = नाव, माटेगांवकर. Not रोगांवर, where the dot means many
    [/ऑ/gu, 'ओ'], [/ॉ/gu, 'ो'], [/[ॲअ]ॅ?/gu, 'अ'], [/ॅ/gu, 'े'],
  ],
  bn: [[/ৎ/gu, 'ত্'], [/ঃ/gu, '']],
  pa: [[/[਼ੱ]/gu, ''], [/ੰ/gu, 'ਂ']],
  gu: [[/[઼ઃ]/gu, '']],
  od: [[/[ୱଵ]/gu, 'ବ'], [/ୟ/gu, 'ଯ'], [/ଃ/gu, '']],
  ml: [[/ൺ/gu, 'ണ്'], [/ൻ/gu, 'ന്'], [/ർ/gu, 'ര്'], [/ൽ/gu, 'ല്'], [/ൾ/gu, 'ള്']],
  te: [[/ఁ/gu, '']],
  kn: [], ta: [],
}

const DIGIT_ZEROS = [0x966, 0x9e6, 0xa66, 0xae6, 0xb66, 0xbe6, 0xc66, 0xce6, 0xd66]

/** The comparison key for a word: no punctuation, one spelling per spoken form. */
export function norm(word: string, lang?: Lang): string {
  let w = word.normalize('NFC').toLowerCase()
  w = w.replace(/[\p{P}\p{S}\p{Z}\u200b-\u200f\ufeff\s]/gu, '')
  w = w.replace(/\p{Nd}/gu, (d) => {
    const c = d.codePointAt(0)!
    const zero = DIGIT_ZEROS.find((z) => c >= z && c < z + 10)
    return zero ? String(c - zero) : d
  })
  if (!lang) return w
  const key = lang.slice(0, 2)
  if (key in BLOCKS) for (const [re, to] of SHARED) w = w.replace(re, to)
  for (const [re, to] of FOLDS[key] ?? []) w = w.replace(re, to)
  return w
}

const FILLERS = new Set(['अं', 'अ', 'उं', 'हं', 'हम्म', 'एं', 'आं', 'उम', 'ओ', 'um', 'uh', 'hmm', 'mm', 'ah', 'अह', 'আ', 'উম', 'ம்', 'అ', 'ಅ'])
export const isFiller = (n: string) => FILLERS.has(n)

/**
 * Vowel length is spelled inconsistently in print and by speech recognition (सुरु/सुरू, सूअर/सुअर)
 * and is not reliable evidence of a misreading. Short words are left alone: कि and की differ.
 */
const LONG = new RegExp(`[${Object.values(BLOCKS).flatMap((b) => [ch(b + 0x40), ch(b + 0x42), ch(b + 0x08), ch(b + 0x0a)]).join('')}]`, 'gu')
export function sameButForLength(a: string, b: string): boolean {
  const loose = (s: string) => s.replace(LONG, (c) => ch(c.codePointAt(0)! - 1))
  return [...a].length >= 4 && loose(a) === loose(b)
}

/**
 * Some printed words cannot be compared with speech at all: numerals ("1936" is spoken as words)
 * and words in another script ("Number" is heard as नंबर). These are never marked.
 */
export function uncheckable(word: string, lang: Lang): boolean {
  const n = norm(word, lang)
  return /\p{Nd}/u.test(n) || /^[a-z]+$/.test(n)
}

/** Joins sentences into portions of at most `max` characters, without cutting a sentence unless it is longer than that. */
export function portions(sentences: string[], max: number): string[] {
  const out: string[] = []
  for (const s of sentences.flatMap((x) => (x.length <= max ? [x] : x.match(new RegExp(`.{1,${max}}(?=\\s|$)|.{1,${max}}`, 'gsu')) ?? []))) {
    const longer = `${out.at(-1)} ${s}`
    if (out.length && longer.length <= max) out[out.length - 1] = longer
    else out.push(s)
  }
  return out
}
