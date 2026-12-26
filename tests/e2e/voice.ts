// A synthetic reader for browser tests. The page's own microphone code runs unchanged: only the
// sound that reaches getUserMedia comes from a file instead of a person.
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import type { Page } from '@playwright/test'
import type { Lang } from '../../lib/languages.ts'
import { speak } from '../../lib/sarvam.ts'
import { concat, readWav, silence, writeWav, type Pcm } from '../../lib/wav.ts'

process.env.QUIET = '1'
const DIR = '.data/voice'
export async function voice(text: string, lang: Lang): Promise<Pcm> {
  mkdirSync(DIR, { recursive: true })
  const file = `${DIR}/${createHash('sha1').update(lang + text).digest('hex')}.wav`
  if (!existsSync(file)) writeFileSync(file, await speak(text, lang))
  return readWav(new Uint8Array(readFileSync(file)))
}
/** Sentences with a breath between them. */
export async function reading(lines: string[], lang: Lang, gap = 0.7): Promise<Pcm> {
  const parts = await Promise.all(lines.map((l) => voice(l, lang)))
  return concat([silence(0.4, 24000), ...parts.flatMap((p) => [p, silence(gap, 24000)]), silence(1.5, 24000)])
}
export async function fakeMic(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __say: string; __deny?: string }
    navigator.mediaDevices.getUserMedia = async () => {
      if (w.__deny) throw new DOMException('test', w.__deny)
      const ctx = new AudioContext(), out = ctx.createMediaStreamDestination()
      const bytes = Uint8Array.from(atob(w.__say), (c) => c.charCodeAt(0))
      const src = ctx.createBufferSource()
      src.buffer = await ctx.decodeAudioData(bytes.buffer)
      src.connect(out)
      // A real microphone is never perfectly silent: it delivers faint room noise from the start.
      const room = ctx.createBufferSource(), hiss = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
      hiss.getChannelData(0).forEach((_, i, all) => { all[i] = (Math.random() - 0.5) * 0.0006 })
      room.buffer = hiss; room.loop = true; room.connect(out); room.start()
      // Like a person, start speaking once the screen shows that it is listening.
      const wait = setInterval(() => { if (document.querySelector('.rec')) { clearInterval(wait); src.start() } }, 50)
      return out.stream
    }
    const query = navigator.permissions.query.bind(navigator.permissions)
    navigator.permissions.query = (async (d: PermissionDescriptor) => ((d.name as string) === 'microphone' ? { state: 'granted' } : query(d))) as typeof query
  })
}
export const say = (page: Page, pcm: Pcm) => page.evaluate((b) => { (window as unknown as { __say: string }).__say = b }, Buffer.from(writeWav(pcm)).toString('base64'))
