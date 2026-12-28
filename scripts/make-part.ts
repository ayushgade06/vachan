// Speaks the computer's lines of the scene, once. The reader's own lines have no recording.
//   node --env-file=.env --env-file=.env.local scripts/make-part.ts
import { writeFileSync } from 'node:fs'
import { save, remove } from '../lib/files.ts'
import { LANGUAGES, type Lang } from '../lib/languages.ts'
import parts from '../lib/parts.json' with { type: 'json' }
import { speak, transcribe } from '../lib/sarvam.ts'
import { displayWords, norm } from '../lib/text.ts'
import { readWav, seconds } from '../lib/wav.ts'

process.env.QUIET = '1'
type Line = { who: string; text: string; key?: string; secs?: number }
const old: string[] = []
for (const p of parts) for (const l of p.lines as Line[]) {
  if (l.who === p.you) continue
  const wav = await speak(l.text, p.lang as Lang, undefined, { speaker: (p.voices as Record<string, string>)[l.who] }), secs = seconds(readWav(wav))
  const heard = (await transcribe(wav, secs, p.lang as Lang)).map((h) => h.text).join(' ')
  const lost = displayWords(l.text).filter((w) => !norm(heard, p.lang as Lang).includes(norm(w, p.lang as Lang)))
  console.log(LANGUAGES[p.lang as Lang].english, l.who, secs.toFixed(1), l.text, lost.length ? `NOT HEARD: ${lost.join(' ')}` : '')
  if (l.key) old.push(l.key)
  l.key = await save('parts', wav, 'audio/wav', 'wav'); l.secs = +secs.toFixed(3)
}
writeFileSync('lib/parts.json', JSON.stringify(parts, null, 2) + '\n')
await remove(old)
