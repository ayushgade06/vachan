'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Cutter } from '@/lib/cutter'
import { concat, resample, writeWav, type Pcm } from '@/lib/wav'
import { openMic, type Mic } from './mic'

export const RATE = 24000
export const wavFile = (pcm: Pcm) => new File([writeWav(resample(pcm, RATE))], 'reading.wav', { type: 'audio/wav' })

type Session = { mic?: Mic; finish: () => void; cancelled?: boolean }
type Options = {
  /** 'whole' keeps everything until stop. A number cuts at silences of that many seconds. */
  cut: 'whole' | number
  onCut: (pcm: Pcm) => void
  /** Stops by itself after the first stretch. */
  once?: boolean
  /** Stops by itself after this many seconds. */
  limit?: number
  onStop?: () => void
}

/** The microphone as three states, with its level written straight to a CSS variable on `meter`. */
export function useMic() {
  const [state, setState] = useState<'off' | 'asking' | 'on'>('off')
  const meter = useRef<HTMLButtonElement>(null)
  const live = useRef<Session | null>(null)
  const lock = useRef<WakeLockSentinel | null>(null)

  const close = useCallback(() => {
    if (live.current) live.current.cancelled = true
    live.current?.mic?.stop()
    live.current = null
    void lock.current?.release().catch(() => {})
    lock.current = null
    setState('off')
  }, [])
  const stop = useCallback(() => { const l = live.current; close(); l?.finish() }, [close])

  const start = useCallback(async (o: Options) => {
    if (live.current) return
    const session: Session = { finish: () => {} }
    live.current = session
    setState('asking')
    try {
      let cutter: Cutter | null = null, total = 0, smooth = 0
      const all: Int16Array[] = []
      const early: Int16Array[] = []
      const take = (data: Int16Array, rate: number) => {
        total += data.length / rate
        if (o.cut === 'whole') all.push(data)
        else {
          const cut = (cutter ??= new Cutter(rate, o.cut)).push(data)
          if (cut) { o.onCut(cut.pcm); if (o.once) { close(); o.onStop?.(); return } }
        }
        if (o.limit && total >= o.limit) stop()
      }
      const mic = await openMic((data, level) => {
        if (session.cancelled) return
        smooth = Math.max(Math.min(1, level * 7), smooth * 0.86)
        meter.current?.style.setProperty('--level', smooth.toFixed(2))
        if (!session.mic) early.push(data)
        else take(data, session.mic.rate)
      })
      if (session.cancelled) return mic.stop()
      session.mic = mic
      session.finish = () => {
        const rest = o.cut === 'whole' ? (all.length ? concat(all.map((data) => ({ rate: mic.rate, data }))) : null) : cutter?.end()?.pcm ?? null
        if (rest) o.onCut(rest)
        o.onStop?.()
      }
      early.forEach((d) => take(d, mic.rate))
      setState('on')
      // A phone must not go to sleep in the middle of a page.
      lock.current = await navigator.wakeLock?.request('screen').catch(() => null) ?? null
    } catch (e) { if (!session.cancelled) close(); throw e }
  }, [close, stop])

  useEffect(() => () => { if (live.current) live.current.cancelled = true; live.current?.mic?.stop(); live.current = null; void lock.current?.release().catch(() => {}) }, [])
  return { state, start, stop, cancel: close, meter }
}

/** True when the browser will show its permission question, so we can say why first. */
export async function willAsk(): Promise<boolean> {
  const p = await navigator.permissions?.query({ name: 'microphone' as PermissionName }).catch(() => null)
  return p?.state === 'prompt'
}
