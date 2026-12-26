'use client'
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { fill, type Dictionary, type Key } from '@/lib/i18n-client'

const Words = createContext<Dictionary>({} as Dictionary)
export const WordsProvider = ({ words, children }: { words: Dictionary; children: ReactNode }) => <Words value={words}>{children}</Words>
export function useT() {
  const words = useContext(Words)
  return useCallback((k: Key, v?: Record<string, string | number>) => fill(words[k] ?? k, v), [words])
}

export class ApiFailure extends Error {
  code: string
  retryable: boolean
  constructor(code: string, message: string, retryable: boolean) { super(message); this.code = code; this.retryable = retryable }
}
/** Calls our own API. A lost connection and a server fault can both be tried again. */
export async function api<T>(path: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const { json, ...rest } = init ?? {}
  let r: Response
  try {
    r = await fetch(path, json === undefined ? rest : { ...rest, method: rest.method ?? 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(json) })
  } catch { throw new ApiFailure('offline', '', true) }
  if (r.status === 204) return undefined as T
  const body = await r.json().catch(() => null)
  if (!r.ok || !body) throw new ApiFailure(body?.error?.code ?? 'server', body?.error?.message ?? '', body?.error?.retryable ?? r.status >= 500)
  return body as T
}
export function useSay() {
  const t = useT()
  return useCallback((e: unknown) => {
    if (!(e instanceof ApiFailure)) return e instanceof Error && e.message.includes('.') && t(e.message as Key) !== e.message ? t(e.message as Key) : t('error.generic')
    const known = t(`error.${e.code}` as Key)
    return known !== `error.${e.code}` ? known : e.message || t('error.generic')
  }, [t])
}

/** One sound at a time across the page. */
export function useSound() {
  const audio = useRef<HTMLAudioElement | null>(null)
  const [playing, setPlaying] = useState<string | null>(null)
  const stop = useCallback(() => { audio.current?.pause(); setPlaying(null) }, [])
  const play = useCallback((src: string) => {
    const a = (audio.current ??= new Audio())
    a.pause()
    a.src = src
    a.onended = a.onerror = () => setPlaying(null)
    setPlaying(src)
    void a.play().catch(() => setPlaying(null))
  }, [])
  useEffect(() => () => audio.current?.pause(), [])
  return { playing, toggle: (src: string) => (playing === src ? stop() : play(src)), stop }
}
