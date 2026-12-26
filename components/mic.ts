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
    node.port.onmessage = ({ data }: MessageEvent<Int16Array>) => {
      let sum = 0
      for (let i = 0; i < data.length; i += 4) sum += (data[i] / 32768) ** 2
      onFrame(data, Math.sqrt((sum * 4) / data.length))
    }
    source.connect(node)
  } catch (e) { stop(); throw e }
  return { rate: ctx.sampleRate, stop }
}
