'use client'
import { BookOpen, Check, Circle, Pause, Play, Users } from 'lucide-react'
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import type { Key } from '@/lib/i18n-client'
import type data from '@/lib/example.json'
import { EXAMPLE_CLUB } from '@/lib/sample-book'
import { useT } from './client'

type Data = typeof data
type Mark = Data['marks'][number]
const at = (m: Pick<Mark, 'sentence' | 'word'>) => `${m.sentence}:${m.word}`

/** One saved reading, replayed: the words fill, three marks are settled, and the page is told back. Nothing is sent anywhere. */
export function Example({ data, next }: { data: Data; next: string }) {
  const t = useT()
  const [step, setStep] = useState<'start' | 'reading' | 'marks' | 'recall' | 'tomorrow' | 'club'>('start')
  const [now, setNow] = useState(0) // seconds into the recording
  const [settled, setSettled] = useState<string[]>([])
  const [playing, setPlaying] = useState('')
  const audio = useRef<HTMLAudioElement | null>(null), over = useRef(() => {})

  // A word that was left out has no time of its own: it passes with the word after it.
  const flat = data.sentences.flatMap((s) => s.words.map((w, i) => ({ ...w, id: `${s.id}:${i}` })))
  const start = (i: number) => flat.slice(i).find((w) => w.s !== null)?.s ?? 0
  const passed = new Map(flat.map((w, i) => [w.id, step !== 'reading' || (now > 0 && now >= start(i))]))
  const marks = flat.flatMap((w) => data.marks.filter((m) => at(m) === w.id))
  const mark = step === 'marks' ? marks.find((m) => !settled.includes(at(m))) : undefined

  const stop = () => { over.current = () => {}; audio.current?.pause(); setPlaying('') }
  useEffect(() => stop, [])
  /** Plays a clip, or a part of one. `then` also runs if the sound cannot be played, so the example never gets stuck. */
  function play(name: string, then = () => {}, from = 0, to = Infinity) {
    stop()
    const a = (audio.current ??= new Audio()), src = `/help/example-${name}.mp3`
    let done = false
    const end = () => { if (done || over.current !== end) return; done = true; a.pause(); setPlaying(''); then() }
    over.current = end
    a.onended = a.onerror = end
    a.ontimeupdate = () => { if (a.currentTime >= to) end() }
    if (!a.src.endsWith(src)) a.src = src
    a.currentTime = from
    setPlaying(name)
    a.play().catch(end)
  }
  useEffect(() => {
    if (step !== 'reading') return
    let frame = 0
    const tick = () => { setNow(audio.current?.currentTime ?? 0); frame = requestAnimationFrame(tick) }
    tick()
    return () => cancelAnimationFrame(frame)
  }, [step])

  const open = mark && at(mark)
  // On a phone the card is below the page of text.
  useEffect(() => { if (open) document.querySelector('.example .card')?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }) }, [open])

  function begin() {
    setSettled([]); setNow(0); setStep('reading'); scrollTo({ top: 0 })
    play('reading', () => setStep('marks'))
  }
  const settle = (m: Mark) => setSettled((all) => [...all, at(m)])
  function moment(m: Mark) {
    if (playing === 'reading') return stop()
    const i = flat.findIndex((w) => w.id === at(m))
    play('reading', undefined, Math.max(0, start(Math.max(0, i - 2)) - 0.1), (flat[i + 1]?.e ?? flat[i].e ?? 0) + 0.15)
  }
  const told = step === 'recall' ? data.recap : step === 'tomorrow' ? data.tomorrow : null, sound = step === 'tomorrow' ? 'tomorrow' : 'recap'
  const wrongPage = (m: Mark) => m.verdict === 'page_error' || m.verdict === 'unsure'

  return (
    <main className="desk example" id="main">
      <div>
        <h1 className="big">{t('example.title')}</h1>
        <p className="hint" style={{ margin: '8px 0 24px' }}>{step === 'recall' ? t('example.told') : step === 'tomorrow' ? t('example.nextDay') : step === 'club' ? t('example.clubLead') : `${t('example.lead')} ${t('example.saved')}`}</p>
        {step === 'club' ? (
          <ol className="stack">
            <li><h2>{t('club.page', { n: 1 })}</h2><p className="book" lang="hi" style={{ color: 'var(--ink)', fontSize: '1.4rem' }}>{data.sentences[0].words.map((w) => w.text).join(' ')}</p></li>
            <li><h2>{t('example.clubPlaying')}</h2><p className="book" lang="hi" style={{ color: 'var(--ink)', fontSize: '1.4rem' }}>{next}</p>
              <button className="btn" onClick={() => (playing ? stop() : play('next'))}>{playing ? <Pause aria-hidden /> : <Play aria-hidden />}{t('desk.play')}</button></li>
          </ol>
        ) : told ? (
          <div className="stack" style={{ gap: 24 }}>
            <section className="stack" style={{ gap: 8 }}>
              <h2>{t('example.said')}</h2>
              <p className="book" lang="hi" style={{ color: 'var(--ink)', fontSize: '1.4rem' }}>{told.text}</p>
              <span><button className="btn" onClick={() => (playing ? stop() : play(sound))}>{playing ? <Pause aria-hidden /> : <Play aria-hidden />}{t('desk.play')}</button></span>
            </section>
            {([true, false] as const).filter((c) => told.points.some((p) => p.covered === c)).map((covered) => (
              <section key={String(covered)} className="stack" style={{ gap: 8 }}>
                <h2>{t(covered ? 'example.covered' : 'recall.missed')}</h2>
                <ul className="points" lang="hi">{told.points.filter((p) => p.covered === covered).map((p) => <li key={p.point} className={covered ? '' : 'missed'}>{covered ? <Check aria-hidden /> : <Circle aria-hidden />}<span>{p.point}{!covered && <q>{p.quote}</q>}</span></li>)}</ul>
              </section>
            ))}
            <p>{step === 'recall' ? t('example.back') : t('example.end')}</p>
          </div>
        ) : (
          <>
            <p className="credit"><span lang="hi"><b>{data.title}</b>, {data.author}</span><a href={data.sourceUrl} target="_blank" rel="noreferrer">{t('home.source')}</a></p>
            <div className="sheet book" lang="hi"><p>{data.sentences.map((s) => (
              <span key={s.id} className="s">{s.words.map((w, i) => {
                const id = `${s.id}:${i}`, m = marks.find((x) => at(x) === id), on = step !== 'start' && passed.get(id)
                const fixed = m && settled.includes(id)
                const text = fixed && wrongPage(m) ? m.heard : w.text
                return <span key={i}><span className={m && on && !fixed ? `mk ${m.verdict}` : `w${on ? (step === 'reading' ? ' inking' : ' ok') : ''}`} style={{ cursor: 'inherit', ...(mark === m && m ? { background: 'var(--mark-wash)' } : {}), ['--d' as string]: `${Math.round(1000 * ((w.e ?? 0) - (w.s ?? 0))) || 70}ms` }}>{text}</span>{' '}</span>
              })}</span>
            ))}</p></div>
          </>
        )}
      </div>

      <aside className="margin" aria-label={t('mark.list')}>
        {mark && (
          <section className="card" key={at(mark)} aria-labelledby="mark-title">
            <h2 id="mark-title">{t(`mark.${mark.verdict}` as Key)}</h2>
            <dl className="pair">
              <div><dt>{t('mark.says')}</dt><dd lang="hi">{mark.page}</dd></div>
              <div><dt>{t('mark.heard')}</dt><dd lang={mark.heard ? 'hi' : undefined} className={mark.heard ? '' : 'none'}>{mark.heard || t('mark.nothing')}</dd></div>
            </dl>
            <p>{t(wrongPage(mark) ? 'example.scan' : mark.verdict === 'skipped' ? 'example.skipped' : 'example.misread')}</p>
            <div className="acts">
              <button className="btn" onClick={() => moment(mark)}>{playing === 'reading' ? <Pause aria-hidden /> : <Play aria-hidden />}{t('mark.replay')}</button>
              {wrongPage(mark)
                ? <button className="btn solid" onClick={() => { stop(); settle(mark) }}>{t('mark.fixPage', { word: mark.heard })}</button>
                : <button className={`btn solid${playing.startsWith('again') ? ' busy' : ''}`} aria-busy={playing.startsWith('again')} disabled={playing.startsWith('again')} onClick={() => play(`again-${mark.sentence}`, () => settle(mark))}><Play aria-hidden />{t('example.second')}</button>}
            </div>
          </section>
        )}
      </aside>

      <div className="dock">
        <p className="say" role="status">{step === 'reading' ? t('example.reading') : mark ? (settled.length ? '' : t('example.found')) : step === 'marks' ? t('desk.clean') : ''}</p>
        <div className="row">
          {step === 'start' && <button className="btn solid" onClick={begin}><Play aria-hidden />{t('example.play')}</button>}
          {step === 'marks' && !mark && <button className="btn solid" onClick={() => { setStep('recall'); scrollTo({ top: 0 }); play('recap') }}>{t('example.tell')}</button>}
          {step === 'recall' && <button className="btn solid" onClick={() => { setStep('tomorrow'); scrollTo({ top: 0 }); play('tomorrow') }}>{t('example.tomorrow')}</button>}
          {step === 'tomorrow' && <button className="btn solid" onClick={() => { setStep('club'); scrollTo({ top: 0 }); play('next') }}>{t('example.club')}</button>}
          {step === 'club' && <>
            <button className="btn quiet" onClick={begin}>{t('example.again')}</button>
            <Link className="btn" href={`/club/${EXAMPLE_CLUB}`} style={{ minHeight: 60 }}><Users aria-hidden />{t('example.clubOpen')}</Link>
            <Link className="btn solid" href="/"><BookOpen aria-hidden />{t('example.yours')}</Link>
          </>}
        </div>
      </div>
    </main>
  )
}
