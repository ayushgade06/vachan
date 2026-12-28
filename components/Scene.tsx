'use client'
import { Mic, Play, Square } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { tag } from '@/lib/languages'
import type { PageView } from '@/lib/view'
import type { Pcm } from '@/lib/wav'
import { api, ApiFailure, useSay, useT } from './client'
import { useMic, wavFile } from './useMic'

/**
 * A scene with parts. A computer voice reads the other lines and stops at yours; the microphone then opens by itself.
 * Each of your lines goes through the same check as any sentence. Marks are settled on the usual screen afterwards.
 */
export function Scene({ initial, names, me }: { initial: PageView; names: Record<string, string>; me: string }) {
  const t = useT(), say = useSay(), mic = useMic(), router = useRouter(), lang = tag(initial.language)
  const lines = initial.sentences
  const [read, setRead] = useState(() => new Set(lines.filter((s) => s.given || s.states.every(Boolean)).map((s) => s.id)))
  const [at, setAt] = useState(-1), [on, setOn] = useState(false), [checking, setChecking] = useState(0), [problem, setProblem] = useState('')
  const player = useRef<HTMLAudioElement | null>(null), sounds = useRef<Map<string, Promise<string>>>(new Map()), run = useRef(0), sent = useRef(new Set(read)), sheet = useRef<HTMLDivElement>(null)
  const src = (id: string) => `/api/pages/${initial.id}/sentences/${id}/audio`
  const load = (id: string) => { if (!sounds.current.has(id)) sounds.current.set(id, fetch(src(id)).then((r) => { if (!r.ok) throw new ApiFailure('offline', '', true); return r.blob() }).then((b) => URL.createObjectURL(b))); return sounds.current.get(id)! }
  useEffect(() => {
    for (const s of lines) if (s.given) void load(s.id).catch(() => sounds.current.delete(s.id))
    return () => { run.current++; player.current?.pause(); for (const x of sounds.current.values()) void x.then(URL.revokeObjectURL, () => {}); sounds.current.clear() }
  }, []) // eslint-disable-line
  useEffect(() => { sheet.current?.querySelector('[aria-current]')?.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }) }, [at])

  const hear = async (id: string) => {
    const a = player.current!
    a.src = await load(id).catch((e) => { sounds.current.delete(id); throw e })
    await new Promise<void>((done, fail) => { a.onended = a.onpause = () => done(); a.onerror = () => fail(new ApiFailure('offline', '', true)); a.play().catch(fail) })
  }
  /** One stretch of speech, up to the first pause of a second. Null if nothing was said. */
  const line = () => new Promise<Pcm | null>((done, fail) => { let pcm: Pcm | null = null; mic.start({ cut: 1.1, once: true, limit: 25, onCut: (p) => { pcm = p }, onStop: () => done(pcm) }).catch(fail) })
  const check = async (id: string, n: number, pcm: Pcm) => {
    const form = new FormData()
    form.set('audio', wavFile(pcm)); form.set('clientId', crypto.randomUUID()); form.set('sequence', String((Date.now() + n) % 1_000_000_000)); form.set('sentenceId', id)
    for (let k = 0; ; k++) try { await api(`/api/pages/${initial.id}/segments`, { method: 'POST', body: form }); return } catch (e) {
      if (!(e as ApiFailure).retryable || k >= 3) throw e
      await new Promise((r) => setTimeout(r, 700 * 2 ** k))
    }
  }
  async function play() {
    const mine = ++run.current, alive = () => run.current === mine
    ;(player.current ??= new Audio()).muted = false
    setOn(true); setProblem('')
    const jobs: Promise<void>[] = []; let wrong: unknown = null
    try {
      // Later rounds begin at the line before the first one that is still missing.
      const open = lines.findIndex((s) => !sent.current.has(s.id)), start = sent.current.size > lines.filter((s) => s.given).length || at >= 0 ? Math.max(0, open - 1) : 0
      for (let i = start; i < lines.length && alive(); i++) {
        const s = lines[i]
        if (!s.given && sent.current.has(s.id)) continue
        setAt(i)
        if (s.given) { await hear(s.id); continue }
        const pcm = await line()
        if (!alive()) return
        if (!pcm) throw new Error('part.silent')
        setChecking((n) => n + 1)
        // The scene goes on while the line is being checked.
        jobs.push(check(s.id, i, pcm).then(() => { sent.current.add(s.id); setRead((r) => new Set(r).add(s.id)) }, (e) => { wrong = e }).finally(() => setChecking((n) => n - 1)))
      }
      await Promise.all(jobs)
      if (!alive()) return
      if (wrong) throw wrong
      return router.refresh() // every line is there: the usual screen takes over
    } catch (e) { if (alive()) setProblem(say(e)) }
    if (alive()) setOn(false)
  }
  function stop() { run.current++; player.current?.pause(); mic.cancel(); setOn(false) }
  const own = lines.filter((s) => !s.given), left = own.filter((s) => !read.has(s.id)).length
  const listening = mic.state === 'on'
  return (
    <main className="plainpage scene" id="main">
      <div className="stack" style={{ gap: 8 }}>
        <h1 className="big" lang={lang}>{initial.title}</h1>
        <p>{t('part.lead', { name: names[me] })}</p>
      </div>
      <div ref={sheet} className="lines">
        {lines.map((s, i) => (
          <div key={s.id} className={`${s.given ? '' : 'yours'}${read.has(s.id) && !s.given ? ' done' : ''}`} aria-current={on && at === i ? 'true' : undefined}>
            <p className="who">{s.given ? (names[s.who!] ? <span lang={lang}>{names[s.who!]}</span> : t('part.narrator')) : <><span lang={lang}>{names[me]}</span>, {t('part.you')}</>}</p>
            <p className="book" lang={lang}>{s.text}</p>
          </div>
        ))}
      </div>
      <div className="dock">
        <p className={`say${problem ? ' problem' : ''}`} role="status">{problem || (listening ? t('part.now') : on && at === lines.length - 1 && checking ? t('desk.catching') : left && at >= 0 && !on ? t('part.left', { n: left }) : '')}</p>
        <div className="row">
          {listening ? <button className="btn solid rec" ref={mic.meter} onClick={mic.stop}><Mic aria-hidden />{t('part.said')}</button>
            : on ? <button className="btn" onClick={stop}><Square aria-hidden fill="currentColor" />{t('desk.stop')}</button>
              : <button className="btn solid" onClick={() => void play()}><Play aria-hidden fill="currentColor" />{t(at >= 0 || left < own.length ? 'part.on' : 'part.start')}</button>}
        </div>
      </div>
    </main>
  )
}
