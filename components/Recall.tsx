'use client'
import { tag } from '@/lib/languages'
import { CalendarPlus, Check, Circle, Mic, Square } from 'lucide-react'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { calendar, returns } from '@/lib/calendar'
import type { Key } from '@/lib/i18n-client'
import type { Lang } from '@/lib/languages'
import { api, useSay, useSound, useT } from './client'
import { PlayButton } from './Cards'
import { useMic, wavFile } from './useMic'

type Told = { text: string; points: { point: string; quote: string; covered: boolean }[] }
const LIMIT = 60

export function Recall({ id, language, initial, read, name, next, then }: { id: string; language: Lang; initial: Told | null; read: string; name: string; next: string; then: Key }) {
  const t = useT(), say = useSay(), mic = useMic(), sound = useSound()
  const [told, setTold] = useState(initial)
  const [version, setVersion] = useState(0)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const [left, setLeft] = useState(LIMIT)
  const lang = tag(language)
  useEffect(() => {
    if (mic.state !== 'on') return setLeft(LIMIT)
    const id = setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000)
    return () => clearInterval(id)
  }, [mic.state])

  async function tell() {
    sound.stop(); setProblem('')
    try {
      await mic.start({ cut: 'whole', limit: LIMIT, onCut: async (pcm) => {
        setBusy(true); setTold(null)
        const form = new FormData(); form.set('audio', wavFile(pcm))
        try { setTold(await api<Told>(`/api/pages/${id}/recap`, { method: 'POST', body: form })); setVersion((v) => v + 1) } catch (e) { setProblem(say(e)) } finally { setBusy(false) }
      } })
    } catch (e) { setProblem(say(e)) }
  }
  async function remove() {
    try { await api(`/api/pages/${id}/recap`, { method: 'DELETE' }); setTold(null) } catch (e) { setProblem(say(e)) }
  }
  function remind() {
    const text = calendar(returns(new Date(read), new Date()), `${t('home.due')} ${name}`, `${location.origin}/read/${id}/recall`)
    const url = URL.createObjectURL(new Blob([text], { type: 'text/calendar' }))
    Object.assign(document.createElement('a'), { href: url, download: 'vachan.ics' }).click()
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
  }
  const covered = told?.points.filter((p) => p.covered) ?? [], missed = told?.points.filter((p) => !p.covered) ?? []
  return (
    <main className="plainpage" id="main">
      <div className="stack">
        <h1 className="big">{t('recall.title')}</h1>
        <p>{t('recall.lead')}</p>
        {!told && <p className="hint">{t('recall.why')}</p>}
      </div>
      {told && (
        <div className="stack" style={{ gap: 28 }}>
          <section className="stack" style={{ gap: 8 }}>
            <h2>{t('recall.said')}</h2>
            <p className="book" lang={lang} style={{ color: 'var(--ink)', fontSize: '1.4rem' }}>{told.text}</p>
            <span className="foot" style={{ justifyContent: 'flex-start' }}><PlayButton sound={sound} src={`/api/pages/${id}/recap?audio&v=${version}`}>{t('desk.play')}</PlayButton><button className="btn quiet danger" onClick={() => void remove()}>{t('recall.remove')}</button></span>
          </section>
          {covered.length > 0 && <section className="stack" style={{ gap: 8 }}><h2>{t('recall.covered')}</h2><ul className="points" lang={lang}>{covered.map((p) => <li key={p.point}><Check aria-hidden />{p.point}</li>)}</ul></section>}
          {missed.length > 0 && <section className="stack" style={{ gap: 8 }}><h2>{t('recall.missed')}</h2><ul className="points" lang={lang}>{missed.map((p) => <li key={p.point} className="missed"><Circle aria-hidden /><span>{p.point}<q>{p.quote}</q></span></li>)}</ul></section>}
          <div className="stack" style={{ gap: 8 }}>
            <p className="hint">{t('recall.later')}</p>
            <button className="btn" style={{ justifySelf: 'start' }} onClick={remind}><CalendarPlus aria-hidden />{t('recall.calendar')}</button>
          </div>
        </div>
      )}
      <div className="dock">
        <p className={`say${problem ? ' problem' : ''}`} role="status">{problem || (busy ? t('recall.thinking') : '')}{mic.state === 'on' && <span aria-hidden style={{ fontVariantNumeric: 'tabular-nums' }}>{left}</span>}</p>
        <div className="row">
          {mic.state === 'on' ? <button className="btn solid rec" ref={mic.meter} onClick={mic.stop}><Square aria-hidden fill="currentColor" />{t('recall.done')}</button>
            : told ? <><button className="btn" onClick={() => void tell()}><Mic aria-hidden />{t('recall.again')}</button><Link className="btn solid" href={next}>{t(then)}</Link></>
              : <><Link className="btn quiet" href={next}>{t('recall.skip')}</Link><button className={`btn solid${busy ? ' busy' : ''}`} aria-busy={busy} disabled={busy || mic.state === 'asking'} onClick={() => void tell()}><Mic aria-hidden />{busy ? t('recall.thinking') : t('recall.start')}</button></>}
        </div>
      </div>
    </main>
  )
}
