import { currentClips, sentencePcm } from '@/lib/book'
import { ApiError } from '@/lib/errors'
import { send } from '@/lib/files'
import { ownPage } from '@/lib/pages'
import { loadAll, recordings } from '@/lib/recordings'
import { route } from '@/lib/route'
import { fade, writeWav } from '@/lib/wav'

/** Plays one sentence: as it is now, as it was before a fix (?take=before), or the moment around one word (?word=3). */
export const GET = route(async (req, { id, sid }) => {
  const { sentences, takes } = await ownPage(id)
  const s = sentences.find((x) => x.id === sid)
  if (!s) throw new ApiError(404, 'not_found', 'That sentence is not on this page.')
  const q = new URL(req.url).searchParams
  const read = await recordings(id)
  let clips = q.get('take') === 'before' ? takes.find((t) => t.sentence_id === sid && t.source === 'read')?.clips ?? [] : currentClips(s, takes, read).clips
  if (q.has('word')) {
    // The nearest words with a recording, so a skipped word plays the join where it is missing.
    const w = Number(q.get('word')), near = [w - 1, w, w + 1].map((i) => s.reading[i]).filter((r) => r?.key && r.s != null && r.e != null)
    const key = near[0]?.key
    const same = near.filter((r) => r!.key === key)
    if (key) clips = [{ key, start: Math.max(0, same[0]!.s! - 0.15), end: same.at(-1)!.e! + 0.15 }]
  }
  if (!clips.length) throw new ApiError(404, 'not_found', 'This sentence has not been read yet.')
  const pcm = fade(sentencePcm(clips, await loadAll(clips)))
  return send(req, writeWav(pcm), 'audio/wav', { 'Cache-Control': 'private, no-store' })
})
