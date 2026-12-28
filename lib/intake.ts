import type { Block } from './sarvam.ts'
import { splitSentences } from './text.ts'

const FURNITURE = /header|footer|footnote|page-?number|folio|image|photograph|chart|diagram|advertisement|caption|table|formula/i

/** Page blocks in reading order → sentences. Running heads, page numbers and pictures are left out. */
export function blocksToSentences(all: Block[]) {
  // Now and then a whole page of prose comes back tagged as a table. Then only the running heads are dropped.
  const prose = all.filter((b) => !FURNITURE.test(b.tag))
  const blocks = prose.some((b) => splitSentences(plain(b.text)).length) ? prose : all.filter((b) => !/header|footer|page-?number|folio|image/i.test(b.tag))
  const out: { text: string; paragraph: number; box: Block['box'] }[] = []
  let paragraph = 0
  for (const b of blocks) {
    const sentences = splitSentences(plain(b.text))
    if (!sentences.length) continue
    // The scan gives one box per paragraph. Each sentence keeps its own share of the height, so removing another sentence cannot move it.
    const all = sentences.reduce((n, s) => n + s.length + 1, 0)
    let before = 0
    // A paragraph that was cut by a column or a figure carries on into the next block.
    const last = out.at(-1)
    if (last && !/[।॥.?!:]["'”’)]*$/u.test(last.text) && /paragraph/i.test(b.tag) && last.paragraph === paragraph - 1 && last.text.length > 60) {
      before += sentences[0].length + 1
      last.text += ' ' + sentences.shift()
      paragraph--
    }
    for (const text of sentences) out.push({ text, paragraph, box: b.box && slice(b.box, before / all, (before += text.length + 1) / all) })
    paragraph++
  }
  return out
}

const slice = ([x0, y0, x1, y1]: NonNullable<Block['box']>, from: number, to: number): NonNullable<Block['box']> => [x0, y0 + from * (y1 - y0), x1, y0 + to * (y1 - y0)]

/** Removes markup, and rejoins words that were hyphenated at the end of a printed line. */
export function plain(s: string): string {
  return s.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
    .replace(/^#{1,6}\s+/gm, '').replace(/\*\*|__/g, '')
    .replace(/(\p{L}\p{M}*)-\s*\n\s*(?=\p{L})/gu, '$1')
    .replace(/\s*\n\s*/g, ' ').trim()
}

/** The type is read from the file itself, not from its name or the browser's claim. */
export function sniff(b: Uint8Array): { type: string; ext: string } | null {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { type: 'image/jpeg', ext: 'jpg' }
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return { type: 'image/png', ext: 'png' }
  if (b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46) return { type: 'application/pdf', ext: 'pdf' }
  return null
}
