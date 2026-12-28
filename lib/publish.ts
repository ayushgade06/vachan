import { tag } from './languages.ts'
import { assemble, currentClips, encodeMp3 } from './book.ts'
import { db, type TimelineItem, type WordNote } from './db.ts'
import { buildEpub } from './epub.ts'
import { ApiError } from './errors.ts'
import { load, remove, save } from './files.ts'
import { dictionary, fill, type Key } from './i18n.ts'
import type { FullPage } from './pages.ts'
import { loadAll, recordings } from './recordings.ts'
import { speak, type Meter } from './sarvam.ts'
import { displayWords } from './text.ts'
import { readWav, seconds } from './wav.ts'

/** What still stands between this page and its listener. */
export function unfinished({ sentences, mismatches }: Pick<FullPage, 'sentences' | 'mismatches'>) {
  const unread = sentences.filter((s) => displayWords(s.text).some((_, i) => !s.reading[i] || s.reading[i]!.st !== 'ok')).length
  return { marks: mismatches.length, unread }
}

export async function publishPage(full: FullPage, opts: { title: string; reader: string; synthetic: boolean; publicId: string; listed?: boolean; picture?: string; words?: WordNote[] }, meter: Meter) {
  const { page, sentences, takes } = full
  const left = unfinished(full)
  if (left.marks || left.unread) throw new ApiError(409, 'unfinished', 'Some words are still open. Settle every mark before publishing.')
  const sql = db()
  const read = await recordings(page.id)
  const parts = sentences.map((sentence) => ({ sentence, ...currentClips(sentence, takes, read) }))
  if (parts.some((p) => !p.clips.length)) throw new ApiError(409, 'unfinished', 'One sentence has no recording. Read it again.')
  const { pcm, timeline } = assemble(parts, await loadAll(parts.flatMap((p) => p.clips)))
  const repaired = timeline.filter((t) => t.repaired).length

  const t = dictionary(page.language)
  const label = (k: string, v: Record<string, string | number> = {}) => fill(t[k as Key], v)
  const prev = page.previous_id ? (await sql`select r.audio_key, r.text from recaps r where r.page_id = ${page.previous_id}`)[0] : null
  const prevAudio = prev ? await load(prev.audio_key) : null
  const others = timeline.some((x) => x.computer) ? label('say.parts') : ''
  const readBy = opts.synthetic ? label('say.synthetic') : [opts.reader && label('say.readBy', { name: opts.reader }), others].filter(Boolean).join('. ')

  const say = async (text: string) => {
    const pcm = readWav(await speak(text, page.language, meter))
    return save('spoken', await encodeMp3(pcm), 'audio/mpeg', 'mp3')
  }
  const { picture = '', words = [] } = opts
  const [audio, title, repairs, previously, pictureKey] = await Promise.all([
    encodeMp3(pcm),
    say([opts.title, page.author, readBy].filter(Boolean).join('. ') + '.'),
    repaired ? say(label('say.repairs', { n: repaired })) : null,
    prev ? say(label('say.previously')) : null,
    picture ? say(`${label('say.picture')}. ${picture}`) : null,
  ])
  const secs = seconds(pcm)
  const epub = buildEpub({
    id: page.id, title: opts.title, bookTitle: page.book_title, author: page.author, reader: opts.reader, synthetic: opts.synthetic,
    language: tag(page.language), sourceUrl: page.source_url, rights: label(`rights.${page.rights_basis}`), modified: new Date(),
    timeline, audio, seconds: secs, previously: prev && prevAudio ? { text: prev.text, audio: prevAudio, seconds: mp3Seconds(prevAudio) } : null,
    picture, words,
    labels: {
      notes: label('notes.title'), picture: label('notes.picture'), words: label('notes.words'), ai: label('notes.ai'),
      previously: label('say.previously'), about: label('book.about'), contents: label('book.contents'), readBy: readBy || label('book.anonymous'),
      source: label('book.source'), rights: label('book.rights'), repairs: label('say.repairs', { n: repaired }), noRepairs: label('book.noRepairs'),
    },
  })
  const [audioKey, epubKey] = await Promise.all([save('books', audio, 'audio/mpeg', 'mp3'), save('books', epub, 'application/epub+zip', 'epub')])
  const spoken = { title, repairs, previously, picture: pictureKey }

  const [old] = await sql`select audio_key, epub_key, spoken from publications where page_id = ${page.id}`
  const [row] = await sql`
    insert into publications (page_id, public_id, title, reader_name, synthetic, audio_key, epub_key, spoken, timeline, seconds, repaired_count, picture, words, listed)
    values (${page.id}, ${opts.publicId}, ${opts.title}, ${opts.reader}, ${opts.synthetic}, ${audioKey}, ${epubKey}, ${JSON.stringify(spoken)}::jsonb, ${JSON.stringify(timeline satisfies TimelineItem[])}::jsonb, ${secs}, ${repaired}, ${picture || null}, ${JSON.stringify(words)}::jsonb, ${opts.listed ?? false})
    on conflict (page_id) do update set title = excluded.title, reader_name = excluded.reader_name, audio_key = excluded.audio_key, epub_key = excluded.epub_key,
      spoken = excluded.spoken, timeline = excluded.timeline, seconds = excluded.seconds, repaired_count = excluded.repaired_count,
      picture = excluded.picture, words = excluded.words, listed = excluded.listed
    returning id, public_id, repaired_count, seconds`
  await sql`update ears set settled_at = now() where publication_id = ${row.id}` // what listeners said was about the old recording
  await sql`update pages set status = 'published' where id = ${page.id}`
  if (old) await remove([old.audio_key, old.epub_key, ...Object.values(old.spoken as Record<string, string | null>)])
  return { publicId: row.public_id as string, repairedCount: row.repaired_count as number, seconds: row.seconds as number }
}

/** Our own recordings are constant 64 kbit/s, so length follows from size. */
export const mp3Seconds = (b: Uint8Array) => (b.length * 8) / 64000
