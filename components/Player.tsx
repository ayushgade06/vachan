'use client'
import { tag } from '@/lib/languages'
import { ChevronLeft, ChevronRight, Download, Pause, Play, Volume2 } from 'lucide-react'
import Link from 'next/link'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import type { TimelineItem, WordNote } from '@/lib/db'
import type { Lang } from '@/lib/languages'
import { api, useT } from './client'
import { Ears } from './Ears'
import { Ask } from './Ask'
import { Translated } from './Translated'
import { VoiceNote } from './VoiceNote'

type Part = 'title' | 'repairs' | 'previously' | 'recap' | 'picture' | 'page'
const SPEEDS = [0.75, 1, 1.25, 1.5, 1.75, 2]

export function Player(p: {
  id: string; ui: string; talk: boolean; title: string; book: string; author: string; reader: string; synthetic: boolean; language: Lang; seconds: number; repaired: number; timeline: TimelineItem[]
  spoken: { title: boolean; repairs: boolean; previously: boolean; picture: boolean }; picture: string | null; words: WordNote[]; previously: string | null; next: string | null; previous: string | null
  /** For a book of several pages: `auto` starts a new page by itself, and the callbacks mark the page's first and last moment. */
  checked: boolean; auto?: boolean; onStart?: () => void; onEnd?: () => void; above?: ReactNode; below?: ReactNode
}) {
  const t = useT(), lang = tag(p.language)
  const audio = useRef<HTMLAudioElement>(null), helper = useRef<HTMLAudioElement>(null), box = useRef<HTMLElement>(null)
  const [part, setPart] = useState<Part>('page')
  const [playing, setPlaying] = useState(false)
  const [time, setTime] = useState(0)
  const [speed, setSpeed] = useState(1)
  const [words, setWords] = useState(false)
  const [announce, setAnnounce] = useState(true)
  const [keys, setKeys] = useState(true)
  const [told, setTold] = useState('') // short, polite, and only for things the audio does not say
  const [problem, setProblem] = useState('')
  const begun = useRef(false), counted = useRef('')
  const [over, setEnded] = useState(''), finished = over === p.id
  const at = Math.max(0, p.timeline.findLastIndex((s) => s.start <= time + 0.05))
  const now = p.timeline[at]
  const store = `vachan:${p.id}`

  useEffect(() => {
    try {
      const s = JSON.parse(localStorage.getItem('vachan:listener') ?? '{}')
      if (typeof s.words === 'boolean') setWords(s.words)
      if (typeof s.announce === 'boolean') setAnnounce(s.announce)
      if (typeof s.keys === 'boolean') setKeys(s.keys)
      if (SPEEDS.includes(s.speed)) setSpeed(s.speed)
      const saved = Number(localStorage.getItem(store))
      if (saved > 1 && saved < p.seconds - 2) setTime(saved)
    } catch { /* storage can be turned off; the player works without it */ }
  }, [store, p.seconds])
  const keep = (v: object) => { try { localStorage.setItem('vachan:listener', JSON.stringify({ words, announce, keys, speed, ...v })) } catch { /* as above */ } }

  const src = (x: Part) => `/api/listen/${p.id}/audio${x === 'page' ? '' : `?part=${x}`}`
  /** Points the one audio element at a part and a moment, and plays it if asked. */
  const cue = useCallback((x: Part, from: number, go: boolean) => {
    const a = audio.current!
    const url = src(x)
    if (!a.src.endsWith(url)) a.src = url
    a.currentTime = from
    a.playbackRate = a.defaultPlaybackRate = speed
    setPart(x)
    if (x === 'page') setTime(from)
    if (go) { setProblem(''); a.play().catch((e: DOMException) => { if (e.name !== 'AbortError') { setPlaying(false); setProblem(t('error.generic')) } }) }
  }, [p.id, speed, t]) // eslint-disable-line
  const parts = useCallback((): Part[] => [
    ...(announce && p.spoken.title ? ['title' as const] : []),
    ...(announce && p.spoken.repairs ? ['repairs' as const] : []),
    ...(p.spoken.previously ? ['previously' as const, 'recap' as const] : []),
    ...(announce && p.spoken.picture ? ['picture' as const] : []),
    'page',
  ], [announce, p.spoken])

  // The same audio element goes on to the next page: phones refuse to start a new one without a tap.
  useEffect(() => { if (p.auto) { setTime(0); begun.current = true; cue(parts()[0], 0, true) } }, [p.id]) // eslint-disable-line

  const toggle = useCallback(() => {
    const a = audio.current!
    helper.current?.pause()
    if (!a.paused) return a.pause()
    if (!begun.current) {
      begun.current = true
      // Coming back to a page goes on where it stopped. A first visit hears the title first.
      return time > 0 ? cue('page', time, true) : cue(parts()[0], 0, true)
    }
    if (part === 'page' && time >= p.seconds - 0.5) return cue('page', 0, true)
    void a.play().catch(() => setProblem(t('error.generic')))
  }, [cue, parts, part, time, p.seconds, t])
  const move = useCallback((step: -1 | 1) => {
    const a = audio.current!, going = !a.paused
    begun.current = true
    if (part !== 'page') return step > 0 ? cue('page', p.timeline[0].start, going) : cue(part, 0, going)
    // "Previous" first returns to the start of this sentence, as music players do.
    const to = step > 0 ? at + 1 : time - now.start > 1.5 ? at : at - 1
    const target = p.timeline[Math.max(0, Math.min(p.timeline.length - 1, to))]
    cue('page', target.start, going)
    if (!going) setTold(t('listen.position', { n: p.timeline.indexOf(target) + 1, total: p.timeline.length }))
  }, [part, at, time, now, cue, p.timeline, t])
  const pace = useCallback((step: -1 | 1) => {
    const next = SPEEDS[Math.max(0, Math.min(SPEEDS.length - 1, SPEEDS.indexOf(speed) + step))]
    setSpeed(next); keep({ speed: next })
    audio.current!.playbackRate = audio.current!.defaultPlaybackRate = next
    setTold(t('listen.speed', { n: next }))
  }, [speed, words, announce, keys, t]) // eslint-disable-line
  const help = useCallback(() => {
    audio.current!.pause()
    const h = helper.current!
    if (!h.paused) return h.pause()
    h.currentTime = 0
    void h.play().catch(() => setTold(t('listen.helpText')))
  }, [t])

  useEffect(() => {
    if (!keys) return
    const on = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      if (e.ctrlKey || e.metaKey || e.altKey || el.closest('input, select, textarea, dialog')) return
      if (el !== document.body && !box.current?.contains(el)) return
      const act = { ' ': el.closest('button, a') ? null : toggle, ArrowLeft: () => move(-1), ArrowRight: () => move(1), ArrowUp: () => pace(1), ArrowDown: () => pace(-1), h: help, H: help }[e.key]
      if (act) { e.preventDefault(); act() }
    }
    addEventListener('keydown', on); return () => removeEventListener('keydown', on)
  }, [keys, toggle, move, pace, help])
  // The lock screen and headset buttons move by sentence too.
  useEffect(() => {
    const m = navigator.mediaSession
    if (!m) return
    m.metadata = new MediaMetadata({ title: p.title, artist: p.reader || 'Vachan', album: p.book })
    m.setActionHandler('previoustrack', () => move(-1)); m.setActionHandler('nexttrack', () => move(1))
    return () => { m.setActionHandler('previoustrack', null); m.setActionHandler('nexttrack', null) }
  }, [move, p.title, p.reader, p.book])

  const ended = () => {
    const order = parts(), i = order.indexOf(part)
    if (part !== 'page') return cue(order[i + 1] ?? 'page', order[i + 1] === 'page' || !order[i + 1] ? time : 0, true)
    setPlaying(false); setTold(t('listen.end')); setEnded(p.id)
    try { localStorage.removeItem(store) } catch { /* as above */ }
    p.onEnd?.()
  }
  const clock = (s: number) => [Math.floor(s / 60), Math.floor(s % 60)]
  const [m, s] = clock(time), [tm, ts] = clock(p.seconds)
  const switches: [string, boolean, (v: boolean) => void][] = [
    [t('listen.words'), words, (v) => { setWords(v); keep({ words: v }) }],
    [t('listen.announce'), announce, (v) => { setAnnounce(v); keep({ announce: v }) }],
    [t('listen.keys'), keys, (v) => { setKeys(v); keep({ keys: v }) }],
  ]
  return (
    <main className="listen" id="main">
      {p.above}
      <div>
        <h1 lang={lang}>{p.title}</h1>
        <p className="by" lang={lang}>{[p.book, p.author].filter(Boolean).join(', ')}</p>
        {p.synthetic ? <p className="by">{t('listen.synthetic')}</p> : p.reader && <p className="by">{t('listen.readBy', { name: p.reader })}</p>}
        {p.timeline.some((x) => x.computer) && <p className="by">{t('listen.parts')}</p>}
        {p.checked && <p className="by">{t('ears.checked')}</p>}
        {p.repaired > 0 && <p className="by">{t('listen.repaired', { n: p.repaired })}</p>}
      </div>

      <section className="controls" ref={box} aria-label={p.title}>
        <button className="btn solid play" onClick={toggle}>{playing ? <Pause aria-hidden fill="currentColor" /> : <Play aria-hidden fill="currentColor" />}{playing ? t('listen.pause') : t('listen.play')}</button>
        <button className="btn" onClick={() => move(-1)}><ChevronLeft aria-hidden />{t('listen.previous')}</button>
        <button className="btn" onClick={() => move(1)}>{part === 'page' ? t('listen.next') : t('listen.skipPreviously')}<ChevronRight aria-hidden /></button>
        <button className="btn" disabled={speed === SPEEDS[0]} onClick={() => pace(-1)}>{t('listen.slower')}</button>
        <button className="btn" disabled={speed === SPEEDS.at(-1)} onClick={() => pace(1)}>{t('listen.faster')}</button>
        <div style={{ gridColumn: '1 / -1' }}>
          <input type="range" className="range" min={0} max={Math.ceil(p.seconds)} step={1} value={Math.round(time)} aria-label={t('listen.seek')} aria-valuetext={t('listen.time', { m, s, tm, ts })}
            onChange={(e) => { begun.current = true; cue('page', Number(e.target.value), !audio.current!.paused) }} />
          <p className="by" style={{ margin: 0, display: 'flex', justifyContent: 'space-between', fontVariantNumeric: 'tabular-nums' }}>
            <span>{t('listen.position', { n: at + 1, total: p.timeline.length })}</span><span>{t('listen.speed', { n: speed })}</span>
          </p>
        </div>
      </section>
      <p className="sr" role="status">{told}</p>
      {problem && <p className="problem" role="alert">{problem}</p>}

      {p.below}

      {words && (
        <div className="now" lang={lang}>
          {part === 'recap' || part === 'previously' ? <p>{p.previously}</p> : part === 'picture' ? <p>{p.picture}</p> : <p>{now.text}</p>}
          {part === 'page' && now.computer && <p className="by" lang={tag(p.ui)} style={{ font: '400 1rem/1.5 var(--ui)' }}>{t('club.computer')}</p>}
          {part === 'page' && now.repaired && <p className="by" lang={tag(p.ui)} style={{ font: '400 1rem/1.5 var(--ui)' }}>{t('listen.repairedHere')}</p>}
        </div>
      )}

      {(p.picture || p.words.length > 0) && (
        <section className="notes" aria-labelledby="notes">
          <h2 id="notes">{t('notes.title')}</h2>
          <p className="by">{t('notes.ai')}</p>
          {p.picture && <><h3>{t('notes.picture')}</h3><p lang={lang}>{p.picture}</p></>}
          {p.words.length > 0 && <><h3>{t('notes.words')}</h3><dl>{p.words.map((w) => <div key={w.word}><dt lang={lang}>{w.word}</dt><dd><span lang={lang}>{w.meaning}</span>{w.source && <> <a href={w.source} rel="noreferrer">{t('book.source')}: {new URL(w.source).hostname}</a></>}</dd></div>)}</dl></>}
        </section>
      )}

      <Translated id={p.id} language={p.language} ui={p.ui} />

      {p.talk && <Ask path={`/api/listen/${p.id}/talk`} onOpen={() => { audio.current!.pause(); helper.current!.pause() }} />}

      <section className="stack" aria-label={t('listen.settings')}>
        <div className="switches">
          {switches.map(([label, on, set]) => <label className="choice" key={label}><input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} /><span>{label}</span></label>)}
        </div>
        <div className="stack" style={{ gap: 8 }}>
          <button className="btn" style={{ justifySelf: 'start' }} onClick={help}><Volume2 aria-hidden />{t('listen.help')}</button>
          <p className="hint">{t('listen.helpText')}</p>
        </div>
      </section>

      {(p.previous || p.next) && (
        <nav className="foot" style={{ justifyContent: 'space-between' }}>
          {p.previous ? <Link className="btn" href={`/listen/${p.previous}`}><ChevronLeft aria-hidden />{t('listen.previousPage')}</Link> : <span />}
          {p.next && <Link className="btn" href={`/listen/${p.next}`}>{t('listen.nextPage')}<ChevronRight aria-hidden /></Link>}
        </nav>
      )}
      {!p.synthetic && <Ears id={p.id} sentence={at} text={now.text} lang={lang} heard={finished} />}
      {!p.synthetic && <VoiceNote id={p.id} language={p.language} onOpen={() => audio.current!.pause()} />}
      <div className="foot" style={{ justifyContent: 'flex-start' }}>
        <a className="btn" href={`/api/listen/${p.id}/epub`}><Download aria-hidden />{t('listen.download')}</a>
        <Link className="btn" href="/">{t('listen.readOne')}</Link>
      </div>

      <audio ref={audio} preload="none" onPlay={() => { setPlaying(true); if (part !== 'page') return; p.onStart?.(); if (!p.synthetic && counted.current !== p.id) { counted.current = p.id; void api(`/api/listen/${p.id}/heard`, { method: 'POST' }).catch(() => {}) } }} onPause={() => setPlaying(false)} onEnded={ended} onError={() => { if (begun.current) { setPlaying(false); setProblem(t('error.generic')) } }}
        onTimeUpdate={(e) => { if (part !== 'page') return; const x = e.currentTarget.currentTime; setTime(x); try { localStorage.setItem(store, x.toFixed(1)) } catch { /* as above */ } }} />
      <audio ref={helper} preload="none" src={`/help/${p.ui}.mp3`} />
    </main>
  )
}
