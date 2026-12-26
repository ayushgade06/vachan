'use client'
import type { Key } from '@/lib/i18n-client'

export type Mic = { rate: number; stop: () => void }

/** Opens the microphone and streams 20 ms frames. Throws an Error whose message is a dictionary key. */
export async function openMic(onFrame: (data: Int16Array, level: number) => void): Promise<Mic> {
  let stream: MediaStream
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('desk.micMissing' satisfies Key)
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
  } catch (e) {
    const name = (e as DOMException).name
    throw new Error((name === 'NotAllowedError' || name === 'SecurityError' ? 'desk.micBlocked' : name === 'NotFoundError' ? 'desk.micMissing' : 'desk.micBusy') satisfies Key)
  }
  // 24 kHz is what the finished book uses. A browser that refuses it keeps its own rate; the WAV header says which.
  let ctx = new AudioContext({ sampleRate: 24000 })
  let source: MediaStreamAudioSourceNode
  try { source = ctx.createMediaStreamSource(stream) } catch { void ctx.close(); ctx = new AudioContext(); source = ctx.createMediaStreamSource(stream) }
  const stop = () => { stream.getTracks().forEach((t) => t.stop()); if (ctx.state !== 'closed') void ctx.close() }
  try {
    await ctx.audioWorklet.addModule('/recorder.js')
    await ctx.resume()
    const node = new AudioWorkletNode(ctx, 'recorder', { numberOfOutputs: 0 })
    // An open microphone is not yet a working one: a slow phone or a Bluetooth headset takes a moment, and the
    // first word would be lost. So wait for real sound, or for 0.8 s of frames if the microphone is muted.
    let flowing = () => {}, frames = 0
    const ready = new Promise<void>((done, fail) => {
      flowing = done
      setTimeout(() => fail(new Error('desk.micBusy' satisfies Key)), 10_000)
    })
    node.port.onmessage = ({ data }: MessageEvent<Int16Array>) => {
      let sum = 0
      for (let i = 0; i < data.length; i += 4) sum += (data[i] / 32768) ** 2
      onFrame(data, Math.sqrt((sum * 4) / data.length))
      if (sum > 0 || ++frames >= 40) flowing()
    }
    source.connect(node)
    await ready
  } catch (e) { stop(); throw e }
  return { rate: ctx.sampleRate, stop }
}
