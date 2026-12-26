// 16-bit mono PCM, in plain JavaScript. Cutting, joining and levelling happen
// on samples, so timings are exact; ffmpeg is used only to encode the result.

export type Pcm = { rate: number; data: Int16Array }

export function readWav(buf: Uint8Array): Pcm {
  const v = new DataView(buf.buffer, buf.byteOffset, buf.byteLength)
  const tag = (o: number) => String.fromCharCode(...buf.subarray(o, o + 4))
  if (buf.length < 44 || tag(0) !== 'RIFF' || tag(8) !== 'WAVE') throw new Error('Not a WAV file')
  let rate = 0, channels = 0, bits = 0, format = 0
  for (let o = 12; o + 8 <= buf.length; ) {
    const size = v.getUint32(o + 4, true)
    if (tag(o) === 'fmt ') {
      format = v.getUint16(o + 8, true)
      channels = v.getUint16(o + 10, true)
      rate = v.getUint32(o + 12, true)
      bits = v.getUint16(o + 22, true)
    } else if (tag(o) === 'data') {
      if ((format !== 1 && format !== 0xfffe) || channels !== 1 || bits !== 16 || rate < 8000 || rate > 96000) break
      const end = Math.min(buf.length, o + 8 + size) // streaming encoders leave the size unset
      return { rate, data: new Int16Array(buf.slice(o + 8, end - ((end - o) % 2)).buffer) }
    }
    o += 8 + size + (size % 2)
  }
  throw new Error('Only 16-bit mono PCM WAV is supported')
}

export function writeWav({ rate, data }: Pcm): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(44 + data.length * 2)
  const v = new DataView(out.buffer)
  const str = (o: number, s: string) => [...s].forEach((c, i) => (out[o + i] = c.charCodeAt(0)))
  str(0, 'RIFF'); v.setUint32(4, 36 + data.length * 2, true); str(8, 'WAVEfmt ')
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true)
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true)
  str(36, 'data'); v.setUint32(40, data.length * 2, true)
  out.set(new Uint8Array(data.buffer, data.byteOffset, data.byteLength), 44)
  return out
}

export const seconds = (p: Pcm) => p.data.length / p.rate

export const slice = (p: Pcm, start: number, end: number): Pcm => ({
  rate: p.rate,
  data: p.data.slice(Math.max(0, Math.round(start * p.rate)), Math.max(0, Math.round(end * p.rate))),
})

export function concat(parts: Pcm[], rate = parts[0]?.rate ?? 24000): Pcm {
  const data = new Int16Array(parts.reduce((n, p) => n + p.data.length, 0))
  let o = 0
  for (const p of parts) { data.set(p.data, o); o += p.data.length }
  return { rate, data }
}

export const silence = (s: number, rate: number): Pcm => ({ rate, data: new Int16Array(Math.round(s * rate)) })

/** Linear resampling. Enough for speech between nearby rates (16, 22.05, 24, 48 kHz). */
export function resample(p: Pcm, rate: number): Pcm {
  if (p.rate === rate) return p
  const step = p.rate / rate
  const data = new Int16Array(Math.floor(p.data.length / step))
  const wide = Math.max(1, Math.round(step)) // average when going down, to limit aliasing
  for (let i = 0; i < data.length; i++) {
    const x = i * step, k = Math.floor(x), f = x - k
    if (wide > 1) {
      let sum = 0, n = 0
      for (let d = 0; d < wide && k + d < p.data.length; d++) { sum += p.data[k + d]; n++ }
      data[i] = sum / n
    } else data[i] = p.data[k] * (1 - f) + (p.data[k + 1] ?? p.data[k]) * f
  }
  return { rate, data }
}

/** Loudness of the voiced part: quiet frames are left out so pauses do not count. */
export function level(p: Pcm): number {
  const n = Math.round(p.rate * 0.03)
  const frames: number[] = []
  for (let o = 0; o + n <= p.data.length; o += n) {
    let s = 0
    for (let i = o; i < o + n; i++) s += p.data[i] ** 2
    frames.push(Math.sqrt(s / n))
  }
  const top = Math.max(0, ...frames)
  const voiced = frames.filter((f) => f > top * 0.15)
  return voiced.length ? Math.sqrt(voiced.reduce((a, f) => a + f * f, 0) / voiced.length) : 0
}

export function gain(p: Pcm, target: number, limit = 6): Pcm {
  const now = level(p)
  if (!now) return p
  let g = Math.min(limit, target / now)
  const peak = p.data.reduce((m, s) => Math.max(m, Math.abs(s)), 1)
  g = Math.min(g, 32000 / peak)
  return { rate: p.rate, data: p.data.map((s) => s * g) }
}

export function fade(p: Pcm, s = 0.01): Pcm {
  const n = Math.min(Math.round(s * p.rate), p.data.length >> 1)
  const data = p.data.slice()
  for (let i = 0; i < n; i++) {
    data[i] = (data[i] * i) / n
    data[data.length - 1 - i] = (data[data.length - 1 - i] * i) / n
  }
  return { rate: p.rate, data }
}

/** Splits long audio at the quietest moment before each limit (Dictate takes 30 s at most). */
export function splitQuiet(p: Pcm, max = 28): Pcm[] {
  const out: Pcm[] = []
  let rest = p
  while (seconds(rest) > max) {
    const n = Math.round(rest.rate * 0.05)
    let best = max, low = Infinity
    for (let t = max - 6; t < max; t += 0.05) {
      const o = Math.round(t * rest.rate)
      let s = 0
      for (let i = o; i < o + n; i++) s += Math.abs(rest.data[i] ?? 0)
      if (s < low) { low = s; best = t + 0.025 }
    }
    out.push(slice(rest, 0, best))
    rest = slice(rest, best, seconds(rest))
  }
  return [...out, rest]
}
