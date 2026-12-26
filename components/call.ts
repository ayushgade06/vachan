'use client'
import { resample } from '@/lib/wav'
import { api } from './client'
import { openMic, type Mic } from './mic'

const RATE = 16000
type State = 'listening' | 'speaking' | 'ended' | 'lost'
type Message = { type: string; audio_base64?: string; event_id?: number }

/** One spoken conversation with the page helper on Sarvam Voice Agents. Returns the way to hang up. */
export async function openCall(id: string, on: (s: State) => void): Promise<() => void> {
  const out = new AudioContext({ sampleRate: RATE }) // made during the click, so the browser lets it play
  const queue = new Set<AudioBufferSourceNode>()
  let mic: Mic | undefined, ws: WebSocket | undefined, next = 0, over = false, joined = false
  let timer: ReturnType<typeof setTimeout> | undefined, quiet: typeof timer
  const hangUp = (state: State = 'ended') => {
    if (over) return
    over = true
    clearTimeout(timer); clearTimeout(quiet); mic?.stop(); ws?.close(); void out.close()
    on(state)
  }
  const send = (type: string, more: object) => ws?.send(JSON.stringify({ type, origin: 'client', timestamp: Date.now() / 1000, ...more }))
  const hush = () => { for (const s of queue) s.stop(); queue.clear(); next = 0; clearTimeout(quiet); on('listening') }
  const play = (b64: string) => {
    let bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
    if (bytes[0] === 0x52 && bytes[1] === 0x49) bytes = bytes.slice(44) // some pieces come as a WAV file
    const pcm = new Int16Array(bytes.buffer, 0, bytes.length >> 1)
    if (!pcm.length) return
    const buffer = out.createBuffer(1, pcm.length, RATE), source = out.createBufferSource()
    buffer.getChannelData(0).set(Float32Array.from(pcm, (x) => x / 32768))
    source.buffer = buffer; source.connect(out.destination)
    next = Math.max(next, out.currentTime + 0.05)
    source.start(next); next += buffer.duration
    queue.add(source)
    source.onended = () => queue.delete(source)
    // Silence is streamed as well, so only real sound counts as speaking. Short pauses between words do not end it.
    if (pcm.some((x) => Math.abs(x) > 600)) {
      on('speaking')
      clearTimeout(quiet)
      quiet = setTimeout(() => on('listening'), (next - out.currentTime) * 1000 + 700)
    }
  }
  try {
    // The microphone comes first: a refusal should not cost a call.
    mic = await openMic((data) => {
      if (!joined || ws?.readyState !== WebSocket.OPEN || !mic) return
      const pcm = resample({ rate: mic.rate, data }, RATE).data
      send('client.media.audio_chunk', { audio_base64: btoa(String.fromCharCode(...new Uint8Array(pcm.buffer))), format: 'audio/wav', sample_rate: RATE })
    })
    const { url, start } = await api<{ url: string; start: object }>(`/api/listen/${id}/talk`, { method: 'POST' })
    await new Promise<void>((ready, fail) => {
      const lost = () => { fail(new Error('ask.failed')); hangUp('lost') }
      timer = setTimeout(lost, 15_000)
      ws = new WebSocket(url)
      ws.onopen = () => send('client.action.interaction_start', start)
      ws.onerror = lost
      ws.onclose = () => (joined ? hangUp() : lost())
      ws.onmessage = ({ data }) => {
        const m = JSON.parse(data as string) as Message
        // Any message means the helper is there: a "connected" message does not always come.
        if (!joined) { joined = true; clearTimeout(timer); timer = setTimeout(hangUp, 125_000); ready() }
        if (m.type === 'server.media.audio_chunk' && m.audio_base64 && !over) play(m.audio_base64)
        else if (m.type === 'server.event.user_interrupt') hush()
        else if (m.type === 'server.system.ping') send('client.system.pong', { event_id: m.event_id })
        // The goodbye is still playing when the helper hangs up.
        else if (m.type === 'server.action.interaction_end') { clearTimeout(timer); timer = setTimeout(hangUp, Math.max(0, next - out.currentTime) * 1000 + 200) }
      }
    })
    return () => hangUp()
  } catch (e) { hangUp('lost'); throw e }
}
