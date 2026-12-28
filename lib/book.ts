// Joins sentence audio into one recording and knows exactly where each sentence starts and ends.

import { spawn } from 'node:child_process'
import type { Clip, Sentence, Take, TimelineItem } from './db.ts'
import { concat, fade, gain, level, resample, seconds, silence, slice, writeWav, type Pcm } from './wav.ts'

export const RATE = 24000
const GAP = 0.3
const PARAGRAPH_GAP = 0.7

export type SentenceAudio = { sentence: Pick<Sentence, 'id' | 'text' | 'paragraph'>; clips: Clip[]; repaired: boolean; computer?: boolean }

export function sentencePcm(clips: Clip[], recordings: Record<string, Pcm>): Pcm {
  return concat(clips.map((c) => fade(resample(slice(recordings[c.key], c.start, c.end), RATE))), RATE)
}

export function assemble(parts: SentenceAudio[], recordings: Record<string, Pcm>): { pcm: Pcm; timeline: TimelineItem[] } {
  const audio = parts.map((p) => sentencePcm(p.clips, recordings))
  // Everyone sits at the reader's own median level, so a repaired sentence does not jump out.
  const levels = audio.map(level).filter(Boolean).sort((a, b) => a - b)
  const target = Math.max(1500, Math.min(5000, levels[levels.length >> 1] ?? 3000))
  const out: Pcm[] = [silence(0.2, RATE)]
  const timeline: TimelineItem[] = []
  let samples = out[0].data.length
  parts.forEach((p, i) => {
    if (i) {
      const gap = silence(p.sentence.paragraph !== parts[i - 1].sentence.paragraph ? PARAGRAPH_GAP : GAP, RATE)
      out.push(gap)
      samples += gap.data.length
    }
    const a = fade(gain(audio[i], target))
    out.push(a)
    timeline.push({ id: p.sentence.id, text: p.sentence.text, paragraph: p.sentence.paragraph, repaired: p.repaired, ...(p.computer && { computer: true as const }), start: samples / RATE, end: (samples + a.data.length) / RATE })
    samples += a.data.length
  })
  out.push(silence(0.4, RATE))
  return { pcm: concat(out, RATE), timeline }
}

/** The audio a sentence has now: the chosen take, or the reading itself. */
export function currentClips(s: Sentence, takes: Take[], read: (s: Sentence) => Clip[]) {
  if (s.given) return { clips: [{ key: s.given.key, start: 0, end: s.given.secs }], repaired: false, computer: true }
  const take = takes.find((t) => t.sentence_id === s.id && t.selected)
  return { clips: take?.clips ?? read(s), repaired: take?.source === 'repaired' }
}

export async function encodeMp3(pcm: Pcm): Promise<Uint8Array<ArrayBuffer>> {
  const { default: bin } = await import('ffmpeg-static')
  return new Promise((resolve, reject) => {
    const p = spawn(bin as unknown as string, ['-hide_banner', '-loglevel', 'error', '-f', 'wav', '-i', 'pipe:0', '-ac', '1', '-c:a', 'libmp3lame', '-b:a', '64k', '-f', 'mp3', 'pipe:1'])
    const out: Buffer[] = []
    let err = ''
    p.stdout.on('data', (d) => out.push(d))
    p.stderr.on('data', (d) => (err += d))
    p.on('error', reject)
    p.on('close', (code) => (code === 0 ? resolve(new Uint8Array(Buffer.concat(out))) : reject(new Error(`ffmpeg: ${err.slice(0, 200)}`))))
    p.stdin.on('error', () => {}) // ffmpeg closing early is reported by its exit code
    p.stdin.end(writeWav(pcm))
  })
}
export { seconds }
