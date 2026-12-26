// Speaks the listener's help text once per language, into public/help. Run after changing listen.helpText:
//   node --env-file=.env scripts/make-help.ts
import { writeFileSync } from 'node:fs'
import { encodeMp3 } from '../lib/book.ts'
import { dictionary } from '../lib/i18n.ts'
import { LANGS, type Lang } from '../lib/languages.ts'
import { speak } from '../lib/sarvam.ts'
import { readWav } from '../lib/wav.ts'

process.env.QUIET = '1'
await Promise.all(['en', ...LANGS.map((l) => l.slice(0, 2))].map(async (l) => {
  const lang = l === 'en' ? 'en-IN' : `${l}-IN`
  const wav = await speak(dictionary(l)['listen.helpText'], lang as Lang, undefined, l === 'en' ? { speaker: 'simran_en_narration' } : {})
  const mp3 = await encodeMp3(readWav(wav))
  writeFileSync(`public/help/${l}.mp3`, mp3)
  console.log(l, Math.round(mp3.length / 1024), 'KB')
}))
