// Cuts a live recording at natural pauses. Pure: samples in, stretches of reading out.

import type { Pcm } from './wav.ts'

const PAUSE = 0.45 // a pause that ends a stretch
const SHORT_PAUSE = 0.9 // after only a word or two, wait longer before cutting
const ENOUGH = 1.2 // seconds of speech that count as a real stretch
const MAX = 20 // never longer than this; the recogniser takes 30 seconds at most
const LEAD = 0.3 // sound kept before the first word
const FLOOR = 0.004

export type Cut = { pcm: Pcm; reason: 'pause' | 'length' | 'end' }

export class Cutter {
  private frames: { data: Int16Array; loud: number }[] = []
  private noise = 0.01
  private speech = 0
  private quiet = 0
  private run = 0
  readonly rate: number
  private pause: number
  /** `pause` is how long a silence must last to end a stretch. One sentence on its own needs longer than running reading. */
  constructor(rate: number, pause = PAUSE) { this.rate = rate; this.pause = pause }

  /** True once words have started in the current stretch. */
  get speaking() { return this.speech > 0 }

  push(data: Int16Array): Cut | null {
    const t = data.length / this.rate
    let sum = 0
    for (const s of data) sum += (s / 32768) ** 2
    const loud = Math.sqrt(sum / data.length)
    // The room's own level is learned from its quietest moments, and forgotten slowly.
    this.noise = loud < this.noise ? this.noise * 0.8 + loud * 0.2 : this.noise * (1 + 0.05 * t) + 1e-6
    const voiced = loud > Math.max(FLOOR, this.noise * 3)
    this.run = voiced ? this.run + t : 0
    this.frames.push({ data, loud })

    if (!this.speech) {
      if (this.run >= 0.06) { this.speech = this.run; this.quiet = 0 }
      else while (this.length() > LEAD + this.run + t) this.frames.shift()
      return null
    }
    if (voiced) { this.speech += t; if (this.run >= 0.06) this.quiet = 0 } else this.quiet += t
    if (this.quiet >= (this.speech >= ENOUGH ? this.pause : Math.max(this.pause, SHORT_PAUSE))) return this.take(this.frames.length, 'pause')
    if (this.length() >= MAX) {
      // No pause came. Cut at the quietest moment of the last five seconds and carry the rest on.
      let at = this.frames.length - 1, low = Infinity, back = 0
      for (let i = this.frames.length - 2; i > 0 && back < 5; i--) {
        const around = this.frames[i - 1].loud + this.frames[i].loud * 2 + this.frames[i + 1].loud
        if (around < low) { low = around; at = i }
        back += this.frames[i].data.length / this.rate
      }
      return this.take(at + 1, 'length')
    }
    return null
  }

  /** What is left when the reader presses stop. Nothing, if nothing was said. */
  end(): Cut | null {
    const cut = this.speech > 0.15 ? this.take(this.frames.length, 'end') : null
    this.frames = []; this.speech = this.quiet = this.run = 0
    return cut
  }

  private length() { return this.frames.reduce((n, f) => n + f.data.length, 0) / this.rate }

  private take(n: number, reason: Cut['reason']): Cut {
    const part = this.frames.slice(0, n)
    this.frames = this.frames.slice(n)
    this.speech = reason === 'length' ? this.frames.filter((f) => f.loud > Math.max(FLOOR, this.noise * 3)).reduce((s, f) => s + f.data.length, 0) / this.rate : 0
    this.quiet = 0
    const data = new Int16Array(part.reduce((s, f) => s + f.data.length, 0))
    let o = 0
    for (const f of part) { data.set(f.data, o); o += f.data.length }
    return { pcm: { rate: this.rate, data }, reason }
  }
}
