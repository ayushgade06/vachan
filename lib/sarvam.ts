// The only file that talks to Sarvam. Server only: it reads the key from the
// environment, never logs audio or text, and records what each call cost.

import { SarvamAIClient } from 'sarvamai'
import { dictateCode, LANGUAGES, type Lang } from './languages.ts'
import type { Heard } from './align.ts'

export class SarvamError extends Error {
  status: number
  service: string
  constructor(service: string, status: number, message: string) {
    super(message)
    this.service = service
    this.status = status
  }
}

/** Every call passes through here first. The app replaces it with the daily-limit check. */
export type Meter = <T>(service: string, paise: number, call: () => Promise<T>) => Promise<T>
const free: Meter = (_s, _p, call) => call()

let client: SarvamAIClient | undefined
function api() {
  return (client ??= new SarvamAIClient({ apiSubscriptionKey: key(), maxRetries: 2, timeoutInSeconds: 60 }))
}

async function run<T>(meter: Meter, service: string, paise: number, call: () => PromiseLike<T>): Promise<T> {
  return meter(service, paise, async () => {
    const t = performance.now()
    try {
      const r = await call()
      log(service, 200, t, paise)
      return r
    } catch (e) {
      const status = (e as { statusCode?: number }).statusCode ?? 0
      const body = (e as { body?: { error?: { message?: string; request_id?: string } } }).body?.error
      log(service, status, t, 0, body?.request_id)
      throw new SarvamError(service, status, body?.message ?? 'No answer from Sarvam')
    }
  })
}
function log(service: string, status: number, t: number, paise: number, requestId?: string) {
  if (process.env.NODE_ENV === 'test' || process.env.QUIET) return
  console.log(JSON.stringify({ service, status, ms: Math.round(performance.now() - t), paise, requestId }))
}

const file = (wav: Uint8Array<ArrayBuffer>, name = 'audio.wav') => new File([wav], name, { type: 'audio/wav' })

// Prices in paise, from docs.sarvam.ai/api/getting-started/pricing (26 Dec 2026).
const SPEECH = 49 / 60 // per second
const chars = (n: number, per1000: number) => (n * per1000) / 1000

/** Saaras v4, verbatim. The page's words are never sent as hints: that would hide misreadings. */
export async function transcribe(wav: Uint8Array<ArrayBuffer>, secs: number, lang: Lang, meter = free, mode: 'verbatim' | 'transcribe' = 'verbatim'): Promise<Heard[]> {
  const r = await run(meter, 'saaras', Math.ceil(secs * SPEECH), () =>
    api().speechToText.transcribe({ file: file(wav), model: 'saaras:v4', mode, language_code: lang, timestamp_granularity: 'word' }))
  const words = (r as { words?: { text: string; start?: number | null; end?: number | null }[] }).words
  if (words) return words.map((w) => ({ text: w.text, start: w.start ?? null, end: w.end ?? null }))
  return (r.transcript ?? '').split(/\s+/).filter(Boolean).map((text) => ({ text, start: null, end: null }))
}

export type Verdict = 'misread' | 'page_error' | 'variant'
export type Dispute = { id: string; page: string; heard: string }

/** Sarvam Prism weighs one sentence's disputes in a single request. */
export async function judge(sentence: string, disputes: Dispute[], lang: Lang, meter = free) {
  const questions = Object.fromEntries(disputes.map((d) => [d.id, {
    type: 'choice' as const,
    instructions: `The scanned page has "${d.page}". The reader said "${d.heard}". Why do they differ?`,
    criteria: {
      misread: `The page is right: "${d.page}" is a real word that makes sense in this sentence, and the reader said a different word, "${d.heard}"`,
      page_error: `The page has a scanning mistake: "${d.page}" is not a real word or makes no sense here, and "${d.heard}" is clearly the intended word`,
      variant: `Both are the same word: "${d.page}" and "${d.heard}" differ only in spelling, a number written as digits or words, or how it is normally pronounced`,
    },
  }]))
  const r = await run(meter, 'prism', 1, () => api().decisions.create({
    model: 'sarvam-prism',
    state: `A person reads a printed ${LANGUAGES[lang].english} book aloud. The text was scanned from paper and may contain character recognition errors. Sentence on the page: ${sentence}`,
    questions,
  }))
  return disputes.map((d) => {
    const a = r.answers[d.id] as { choice?: string; probabilities?: Record<string, number> } | undefined
    const verdict = (a?.choice ?? 'misread') as Verdict
    return { id: d.id, verdict, probability: a?.probabilities?.[verdict] ?? 0 }
  })
}

/** Prism answers, for each key point, whether the spoken recap covered it. */
export async function covered(recap: string, points: string[], meter = free): Promise<number[]> {
  const r = await run(meter, 'prism', 1, () => api().decisions.create({
    model: 'sarvam-prism',
    state: `A reader closed the book and retold the page from memory: "${recap}"`,
    questions: Object.fromEntries(points.map((p, i) => [`p${i}`, {
      type: 'noul' as const,
      instructions: `Did the reader mention this point, in any words? "${p}"`,
      criteria: { true: 'The retelling states or clearly implies this point', false: 'The retelling does not mention this point' },
    }])),
  }))
  return points.map((_, i) => (r.answers[`p${i}`] as { noul?: number })?.noul ?? 0)
}

/**
 * Sarvam 105B, asked for JSON. Without JSON mode it can spend its whole budget on reasoning and
 * answer nothing. With it, and reasoning off, it answers in about a second.
 */
export async function ask<T>(system: string, user: string, meter = free, max = 2000): Promise<T | null> {
  const r = (await run(meter, '105b', 5, () => api().chat.completions({
    model: 'sarvam-105b', temperature: 0.2, max_tokens: max, reasoning_effort: null, response_format: { type: 'json_object' },
    messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
  } as never))) as { choices?: { message?: { content?: string | null } }[] }
  return json<T>(r.choices?.[0]?.message?.content ?? '')
}

/** Bulbul v4 speaks titles, navigation and notices. It never reads the book. */
export async function speak(text: string, lang: Lang, meter = free, opts: { speaker?: string; rate?: 16000 | 24000 } = {}) {
  const r = await run(meter, 'bulbul', Math.ceil(chars(text.length, 200)), () => api().textToSpeech.convert({
    text, language_code: lang, model: 'bulbul:v4-flash',
    speaker: (opts.speaker ?? LANGUAGES[lang].voice) as never, speech_sample_rate: (opts.rate ?? 24000) as never,
  } as never))
  return new Uint8Array(Buffer.from((r as { audios: string[] }).audios.join(''), 'base64'))
}

export async function createVoice(wav: Uint8Array<ArrayBuffer>, name: string, lang: Lang, meter = free): Promise<string> {
  const r = await run(meter, 'voice', 0, () => api().voiceCloning.createVoice({ file: file(wav, 'reference.wav'), name, language: lang } as never))
  return (r as { data: { voice_id: string } }).data.voice_id
}
export async function cloneSpeech(voiceId: string, text: string, lang: Lang, meter = free) {
  const r = await run(meter, 'voice', Math.ceil(chars(text.length, 200)), () => api().voiceCloning.convert({
    voice_id: voiceId, text, language_code: lang, output_audio_codec: 'wav', speech_sample_rate: 24000,
  } as never))
  const { audio_b64, audioB64, audio } = r as unknown as Record<string, string>
  return new Uint8Array(Buffer.from(audio_b64 ?? audioB64 ?? audio, 'base64'))
}
export const deleteVoice = (id: string) => run(free, 'voice', 0, () => api().voiceCloning.deleteVoice(id))

/** Dictate turns a spoken recap into clean text. Clips are at most 30 seconds. */
export async function dictate(wav: Uint8Array<ArrayBuffer>, secs: number, lang: Lang, meter = free): Promise<string> {
  const r = await run(meter, 'dictate', Math.ceil((secs * 50) / 60), () =>
    api().dictate.transcribe({ file: file(wav), language_code: dictateCode(lang) } as never))
  return (r as { text: string }).text
}

/** A listener's note is casual. A book is not: the casual style puts English words into it. */
export async function translate(input: string, from: Lang | 'en-IN' | 'auto', to: Lang | 'en-IN', meter = free, style: 'modern-colloquial' | 'formal' = 'modern-colloquial'): Promise<string> {
  const r = await run(meter, 'mayura', Math.ceil(chars(input.length, 200)), () => api().text.translate({
    input, source_language_code: from, target_language_code: to, model: 'mayura:v1', mode: style,
  } as never))
  return (r as { translated_text: string }).translated_text
}

/** Document AI reads the photo. It is a job: start it here, then ask `parsed` until it is done. */
export async function parsePage(image: Uint8Array<ArrayBuffer>, name: string, type: string, lang: Lang, meter = free): Promise<string> {
  const r = await run(meter, 'vision', 50, () => api().docAi.parse({ file: [new File([image], name, { type })], language: lang, output_format: 'json' } as never))
  return (r as { job_id: string }).job_id
}
export type Block = { text: string; tag: string; order: number; box: [number, number, number, number] | null }
export async function parsed(jobId: string): Promise<{ state: 'working' | 'failed' } | { state: 'done'; blocks: Block[] }> {
  const s = (await run(free, 'vision', 0, () => api().docAi.getStatus(jobId))) as { status: string }
  if (s.status === 'failed' || s.status === 'rejected') return { state: 'failed' }
  if (s.status !== 'completed' && s.status !== 'partially_completed') return { state: 'working' }
  const r = (await run(free, 'vision', 0, () => api().docAi.getResults(jobId))) as {
    documents?: { pages?: { blocks?: { text?: string; layout_tag?: string; reading_order?: number; bbox_norm?: number[] }[] }[] }[]
  }
  const blocks = (r.documents ?? []).flatMap((d) => d.pages?.[0]?.blocks ?? []).map((b) => ({
    text: b.text ?? '', tag: b.layout_tag ?? '', order: b.reading_order ?? 0,
    box: b.bbox_norm?.length === 4 ? (b.bbox_norm as Block['box']) : null,
  }))
  return { state: 'done', blocks: blocks.sort((a, b) => a.order - b.order) }
}

/** Asks an open-weight image model on Token Factory (Gemma 4) about a photo. It answers in JSON or not at all. */
export async function look<T>(system: string, user: string, image: Uint8Array, type: string, meter = free): Promise<T | null> {
  const r = await run(meter, 'gemma', 5, () => post<{ choices?: { message?: { content?: string | null } }[] }>(
    'https://api.sarvam.ai/v2/chat/completions', { 'api-subscription-key': key() }, {
      model: 'gemma4', temperature: 0, max_tokens: 400, response_format: { type: 'json_object' },
      messages: [{ role: 'system', content: system }, { role: 'user', content: [
        { type: 'text', text: user }, { type: 'image_url', image_url: { url: `data:${type};base64,${Buffer.from(image).toString('base64')}` } },
      ] }],
    }))
  return json<T>(r.choices?.[0]?.message?.content ?? '')
}

/** Managed Agents is a separate service with its own address and headers. */
export const agents = <T>(path: string, body?: unknown, method = body === undefined ? 'GET' : 'POST') =>
  post<T>(`https://chat.sarvamclaw.sarvam.ai${path}`, { authorization: `Bearer ${key()}`, 'x-panja-origin': 'managed_agents' }, body, method)

type Turn = { status: string; structuredOutput?: unknown; output?: { parts?: { toolName?: string; output?: { results?: { url?: string }[] } }[] }[] }
/** One question to one of our agents. It gives up after `seconds`, and the conversation is deleted either way. `found` lists the pages its searches returned. */
export async function askAgent(name: string, text: string, seconds: number, meter = free): Promise<{ output: unknown; found: string[] }> {
  const turn = await run(meter, 'agent', 500, async () => {
    const agent = (await agents<{ data: { id: string; name: string }[] }>('/v2/agents?limit=100')).data.find((a) => a.name === name)
    if (!agent) throw { statusCode: 404, body: { error: { message: `The agent ${name} is not deployed. Run npm run agent.` } } }
    const { id } = await agents<{ id: string }>('/v1/conversations', { agentId: agent.id })
    try {
      const { responseId } = await agents<{ responseId: string }>('/v1/responses', { id, stream: false, message: { id: crypto.randomUUID(), role: 'user', parts: [{ type: 'text', text }] } })
      const until = Date.now() + seconds * 1000, at = `/v1/conversations/${id}/responses/${responseId}`
      while ((await agents<Turn>(`${at}/status`)).status === 'in_progress') {
        if (Date.now() > until) {
          await agents(`/v1/conversations/${id}/stop`, {}).catch(() => {})
          return null // its tokens are spent, so it stays on the meter
        }
        await new Promise((r) => setTimeout(r, 1500))
      }
      return await agents<Turn>(at)
    } finally {
      await agents(`/v1/conversations/${id}`, undefined, 'DELETE').catch(() => {})
    }
  })
  if (!turn) throw new SarvamError('agent', 408, `The agent ${name} took longer than ${seconds} seconds`)
  const parts = (turn.output ?? []).flatMap((m) => m.parts ?? [])
  return { output: turn.structuredOutput ?? null, found: parts.flatMap((p) => p.output?.results ?? []).map((r) => r.url ?? '').filter(Boolean) }
}

function key() {
  if (!process.env.SARVAM_API_KEY) throw new SarvamError('config', 500, 'SARVAM_API_KEY is not set')
  return process.env.SARVAM_API_KEY
}
/** For the services the SDK does not cover. Failures have the SDK's shape, so `run` treats them the same way. */
async function post<T>(url: string, headers: Record<string, string>, body?: unknown, method = 'POST'): Promise<T> {
  const r = await fetch(url, { method, headers: { ...headers, 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(60_000) })
  const text = await r.text()
  if (!r.ok) throw { statusCode: r.status, body: { error: { message: text.slice(0, 300) } } }
  return (text ? JSON.parse(text) : null) as T
}
function json<T>(text: string): T | null {
  try {
    return JSON.parse(text.slice(text.search(/[[{]/), Math.max(text.lastIndexOf('}'), text.lastIndexOf(']')) + 1)) as T
  } catch {
    return null
  }
}

/** Voice Agents has its own key. Without it, or without an agent, listeners are not offered a call. */
export const canTalk = () => !!process.env.SARVAM_AGENTS_KEY && !!process.env.SARVAM_VOICE_AGENT
export const TALK_SECONDS = 120 // also set in the agent, which hangs up by itself
/** An address for one call, signed by Sarvam, so the key never reaches the browser. ₹3.50 for each started minute, booked in full. */
export async function openCall(meter = free): Promise<string> {
  const { url } = await run(meter, 'voice-agent', (TALK_SECONDS / 60) * 350, () => post<{ url: string }>(
    `https://apps.sarvam.ai/api/app-runtime/${process.env.SARVAM_VOICE_AGENT}/url?interaction_type=call`, { 'x-api-key': process.env.SARVAM_AGENTS_KEY! }, undefined, 'GET'))
  const at = new URL(url)
  for (const [k, v] of Object.entries({ user_identifier: 'listener', user_identifier_type: 'custom', input_sample_rate: '16000', output_sample_rate: '16000', interaction_type: 'call' })) at.searchParams.set(k, v)
  return at.href
}
