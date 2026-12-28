import type { FullPage } from './pages.ts'
import { displayWords } from './text.ts'

/** What the reader's browser needs, and nothing about storage or other services. */
export function view({ page, sentences, mismatches, takes }: FullPage) {
  return {
    id: page.id, status: page.status, title: page.book_title, author: page.author, language: page.language,
    sampleId: page.sample_id, sourceUrl: page.source_url, cursor: page.cursor, hasPhoto: !!page.image_key, photoType: page.image_type,
    sentences: sentences.map((s) => {
      const selected = takes.find((t) => t.sentence_id === s.id && t.selected)
      return {
        id: s.id, paragraph: s.paragraph, text: s.text, words: displayWords(s.text), box: s.block_box, who: s.speaker, given: !!s.given, edited: s.text !== s.original_text,
        states: displayWords(s.text).map((_, i) => s.reading[i]?.st ?? null),
        fixed: selected ? ('repaired' as const) : takes.some((t) => t.sentence_id === s.id && t.source === 'read') ? ('reread' as const) : null,
        hasBefore: takes.some((t) => t.sentence_id === s.id && t.source === 'read'),
      }
    }),
    marks: mismatches.map((m) => ({ id: m.id, sentenceId: m.sentence_id, word: m.word_index, page: m.page_word, heard: m.heard_word, verdict: m.verdict })),
  }
}
export type PageView = ReturnType<typeof view>
export type SentenceView = PageView['sentences'][number]
export type MarkView = PageView['marks'][number]
