import type { Heard } from './align.ts'
import { db, type Clip, type Sentence } from './db.ts'
import { load } from './files.ts'
import { clipsOf } from './reading.ts'
import { readWav, type Pcm } from './wav.ts'

export async function heardByKey(pageId: string): Promise<Record<string, Heard[]>> {
  const rows = await db()`select audio_key, words from segments where page_id = ${pageId} and words is not null`
  return Object.fromEntries(rows.map((r) => [r.audio_key, r.words as Heard[]]))
}

/** A function that gives any sentence's clips from the stored readings of its page. */
export async function recordings(pageId: string): Promise<(s: Sentence) => Clip[]> {
  const heard = await heardByKey(pageId)
  return (s) => clipsOf(s.reading, heard)
}

export async function loadAll(clips: Clip[]): Promise<Record<string, Pcm>> {
  const keys = [...new Set(clips.map((c) => c.key))]
  return Object.fromEntries(await Promise.all(keys.map(async (k) => [k, readWav(await load(k))] as const)))
}
