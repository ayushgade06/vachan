import { db, type TimelineItem, type WordNote } from './db.ts'
import type { Lang } from './languages.ts'

export type Publication = {
  id: string; page_id: string; public_id: string; title: string; reader_name: string; synthetic: boolean
  audio_key: string; epub_key: string; spoken: { title: string | null; repairs: string | null; previously: string | null; picture?: string | null }
  picture: string | null; words: WordNote[]
  timeline: TimelineItem[]; seconds: number; repaired_count: number; created_at: string
  language: Lang; book_title: string; author: string; source_url: string | null; reader_id: string
  checked: boolean; recap_key: string | null; recap_text: string | null; next_id: string | null; previous_id: string | null
}

/** A published page as the player takes it. Storage keys stay on the server. */
export const forPlayer = (p: Publication) => ({
  id: p.public_id, title: p.title, book: p.book_title, author: p.author, reader: p.reader_name, synthetic: p.synthetic, language: p.language, seconds: p.seconds, repaired: p.repaired_count, timeline: p.timeline,
  spoken: { title: !!p.spoken.title, repairs: !!p.spoken.repairs, previously: !!p.spoken.previously && !!p.recap_key, picture: !!p.spoken.picture }, picture: p.picture, words: p.words, previously: p.recap_text, checked: p.checked, next: p.next_id, previous: p.previous_id,
})

export async function publication(publicId: string): Promise<Publication | null> {
  if (!/^[\w-]{10,40}$/.test(publicId)) return null
  const [p] = await db()`
    select b.*, exists (select 1 from ears e where e.publication_id = b.id and e.sentence is null and e.settled_at is null)
        and not exists (select 1 from ears e where e.publication_id = b.id and e.sentence is not null and e.settled_at is null) as checked, p.language, p.book_title, p.author, p.source_url, p.reader_id, r.audio_key as recap_key, r.text as recap_text,
      (select n.public_id from publications n join pages np on np.id = n.page_id where np.previous_id = p.id order by n.created_at limit 1) as next_id,
      (select n.public_id from publications n where n.page_id = p.previous_id) as previous_id
    from publications b join pages p on p.id = b.page_id left join recaps r on r.page_id = p.previous_id
    where b.public_id = ${publicId}`
  return (p as Publication) ?? null
}
