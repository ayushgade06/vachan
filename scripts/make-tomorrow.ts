// Adds the next day to the example: the same page told again, by a computer voice, this time with what was missed.
// Written down by Dictate and scored by Prism, as in the app. Run it after make-example.ts:
//   node --env-file=.env scripts/make-tomorrow.ts
import { readFileSync, writeFileSync } from 'node:fs'
import { encodeMp3 } from '../lib/book.ts'
import { covered, dictate, speak } from '../lib/sarvam.ts'
import { readWav, resample, seconds, writeWav } from '../lib/wav.ts'

process.env.QUIET = '1'
const file = 'lib/example.json', data = JSON.parse(readFileSync(file, 'utf8'))
const TOLD = 'रमज़ान के तीस रोज़ों के बाद आज ईद है। सुबह बहुत सुहानी है। पेड़ों पर अनोखी हरियाली है, खेतों में रौनक है और आसमान में लाली छाई है।'
const pcm = readWav(await speak(TOLD, 'hi-IN'))
const text = await dictate(writeWav(resample(pcm, 16000)), seconds(pcm), 'hi-IN')
const points = data.recap.points as { point: string; quote: string }[]
const scores = await covered(text, points.map((p) => p.point))
console.log(text, scores)
writeFileSync('public/help/example-tomorrow.mp3', await encodeMp3(pcm))
writeFileSync(file, JSON.stringify({ ...data, tomorrow: { text, points: points.map((p, i) => ({ ...p, covered: scores[i] >= 0.5 })) } }, null, 2) + '\n')
