'use client'
import { tag } from '@/lib/languages'
import { CalendarPlus, Check, Circle, Mic, Square } from 'lucide-react'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { calendar, returns } from '@/lib/calendar'
import type { Key } from '@/lib/i18n-client'
import type { Lang } from '@/lib/languages'
import type { Insights } from '@/lib/db'
import type { Gap } from '@/lib/gaps'
import { Ask } from './Ask'
import { api, useSay, useSound, useT } from './client'
import { PlayButton } from './Cards'
import { download } from './download'
import { Gaps, Slips, Why, type Slip } from './Practice'
import { useMic, wavFile } from './useMic'

type Point = { point: string; quote: string; covered: boolean }
type Told = { text: string; points: Point[]; part?: boolean; why?: Insights['why'] | null }
const LIMIT = 60
const count = (p: { covered: boolean }[]) => `${p.filter((x) => x.covered).length}/${p.length}`

/** `missed` is set on a later day, when the page is due: the lines whose meaning was left out last time. */
export function Recall({ id, language, initial, missed: cues, read, name, next, then, ui, gaps, why, slips, history, talk }: { id: string; language: Lang; initial: Told | null; missed: string[]; read: string; name: string; next: string; then: Key; ui: string; gaps: Gap[]; why: Insights['why'] | null; slips: Slip[]; history: string[]; talk: boolean }) {
  const t = useT(), say = useSay(), mic = useMic(), sound = useSound()
  const [told, setTold] = useState(initial)
  const [only, setOnly] = useState(cues.length > 0), [past, setPast] = useState(history)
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
        if (only) form.set('missed', '1')
        try {
          const now = await api<Told>(`/api/pages/${id}/recap`, { method: 'POST', body: form })
          setTold(now); setVersion((v) => v + 1); setOnly(false)
          if (now.points.length) setPast((p) => [...p, count(now.points)])
        } catch (e) { setProblem(say(e)) } finally { setBusy(false) }
      } })
    } catch (e) { setProblem(say(e)) }
  }
  async function remove() {
    try { await api(`/api/pages/${id}/recap`, { method: 'DELETE' }); setTold(null) } catch (e) { setProblem(say(e)) }
  }
  function remind() {
    download(calendar(back, `${t('home.due')} ${name}`, `${location.origin}/read/${id}/recall`), 'vachan.ics')
  }
  const covered = told?.points.filter((p) => p.covered) ?? [], missed = told?.points.filter((p) => !p.covered) ?? []
  const share = told?.points.length ? covered.length / told.points.length : 1
  const back = told ? returns(new Date(read), new Date(), share) : []
  return (
    <main className="plainpage" id="main">
      <div className="stack">
        <h1 className="big">{t('recall.title')}</h1>
        <p>{t(only ? 'recall.only' : 'recall.lead')}</p>
        {!told && !only && <p className="hint">{t('recall.why')}</p>}
        {only && !told && <ul className="points" lang={lang}>{cues.map((q) => <li key={q}><Circle aria-hidden /><span><q>{q}</q></span></li>)}</ul>}
      </div>
      {told && (
        <div className="stack" style={{ gap: 28 }}>
          <section className="stack" style={{ gap: 8 }}>
            <h2>{t('recall.said')}</h2>
            <p className="book" lang={lang} style={{ color: 'var(--ink)', fontSize: '1.4rem' }}>{told.text}</p>
            {!told.part && <span className="foot" style={{ justifyContent: 'flex-start' }}><PlayButton sound={sound} src={`/api/pages/${id}/recap?audio&v=${version}`}>{t('desk.play')}</PlayButton><button className="btn quiet danger" onClick={() => void remove()}>{t('recall.remove')}</button></span>}
          </section>
          {covered.length > 0 && <section className="stack" style={{ gap: 8 }}><h2>{t('recall.covered')}</h2><ul className="points" lang={lang}>{covered.map((p) => <li key={p.point}><Check aria-hidden />{p.point}</li>)}</ul></section>}
          {missed.length > 0 && <section className="stack" style={{ gap: 8 }}><h2>{t('recall.missed')}</h2><ul className="points" lang={lang}>{missed.map((p) => <li key={p.point} className="missed"><Circle aria-hidden /><span>{p.point}<q>{p.quote}</q></span></li>)}</ul></section>}
          {past.length > 1 && <p className="hint">{t('recall.history')} <bdi>{past.join(', ')}</bdi></p>}
          <Gaps gaps={gaps} lang={lang} />
          {(told.why ?? why) && <Why why={(told.why ?? why)!} lang={lang} />}
          <Slips pageId={id} slips={slips} lang={lang} sound={sound} />
          {talk && <Ask path={`/api/pages/${id}/talk`} onOpen={sound.stop} />}
          <div className="stack" style={{ gap: 8 }}>
            {back.length ? <><p className="hint" suppressHydrationWarning>{t('recall.back', { day: back[0].toLocaleDateString(`${ui}-IN`, { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Kolkata' }) })} {t(share < 0.5 ? 'recall.soon' : 'recall.longer')}</p>
              <button className="btn" style={{ justifySelf: 'start' }} onClick={remind}><CalendarPlus aria-hidden />{t('recall.calendar')}</button></>
              : <p className="hint">{t('recall.known')}</p>}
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
