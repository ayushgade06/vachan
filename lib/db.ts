import { neon } from '@neondatabase/serverless'
import type { Lang } from './languages.ts'

let client: ReturnType<typeof neon<false, false>> | undefined
export function db() {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not set')
  return (client ??= neon(process.env.DATABASE_URL))
}

export type WordState = 'ok' | 'misread' | 'page_error' | 'unsure' | 'skipped'
/** How one printed word was read: which recording, which heard words, and when (seconds). */
export type WordReading = { st: WordState; key?: string; a?: number; b?: number; s?: number | null; e?: number | null }
export type Clip = { key: string; start: number; end: number }

export type Page = {
  id: string; reader_id: string; previous_id: string | null; sample_id: string | null
  book_title: string; author: string; language: Lang; source_url: string | null; rights_basis: string
  image_key: string | null; image_type: string | null; parse_job_id: string | null
  status: 'parsing' | 'review' | 'reading' | 'published' | 'failed'; cursor: number
  insights: Insights | null; picture: string | null; words: WordNote[] | null; words_at: string | null; created_at: string
}
/** A hard word explained by AI. The source is a page its own search returned, or nothing. */
export type WordNote = { word: string; meaning: string; source: string | null }
export type Insights = { title: string; points: { point: string; quote: string }[]; why?: { question: string; quote: string } }
export type Sentence = {
  id: string; page_id: string; position: number; paragraph: number; text: string; original_text: string
  block_box: [number, number, number, number] | null; reading: (WordReading | null)[]
  /** In a scene with parts: who speaks, and the computer's recording of the line. The reader's own lines have none. */
  speaker: string | null; given: { key: string; secs: number } | null
}
export type Mismatch = {
  id: string; sentence_id: string; word_index: number; page_word: string; heard_word: string
  verdict: 'misread' | 'page_error' | 'unsure' | 'skipped' | 'extra'; probability: number | null; resolution: string | null
}
export type Take = { id: string; sentence_id: string; source: 'read' | 'reread' | 'repaired'; clips: Clip[]; selected: boolean }
export type TimelineItem = { id: string; text: string; start: number; end: number; repaired: boolean; paragraph: number; computer?: true }
