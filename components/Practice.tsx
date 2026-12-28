'use client'
import { Check, Eye } from 'lucide-react'
import { useState } from 'react'
import type { Gap } from '@/lib/gaps'
import { api, useSay, useSound, useT } from './client'
import { PlayButton } from './Cards'

type Sound = ReturnType<typeof useSound>
export type Slip = { id: string; sentenceId: string; at: number; word: string; text: string }

/** Two lines from the page with a word missing. The answer shows at once, and nothing is scored or kept. */
export function Gaps({ gaps, lang }: { gaps: Gap[]; lang: string }) {
  const t = useT()
  const [picked, setPicked] = useState<Record<number, string>>({})
  if (!gaps.length) return null
  return (
    <section className="stack" aria-labelledby="gaps">
      <h2 id="gaps">{t('gaps.title')}</h2>
      {gaps.map((g, i) => (
        <div key={i} className="stack" style={{ gap: 8 }} role="group" aria-label={t('gaps.line', { n: i + 1 })}>
          <p className="book" lang={lang} style={{ color: 'var(--ink)', fontSize: '1.3rem' }}>{g.before}{picked[i] ? <mark className="found">{g.word}</mark> : <span className="gap"><span className="sr">{t('gaps.missing')}</span></span>}{g.after}</p>
          {!picked[i] && <span className="foot" style={{ justifyContent: 'flex-start' }}>{g.options.map((o) => <button key={o} className="btn" lang={lang} onClick={() => setPicked((p) => ({ ...p, [i]: o }))}>{o}</button>)}</span>}
          <p role="status" className="hint">{picked[i] && (picked[i] === g.word ? t('gaps.right') : t('gaps.shown', { word: g.word }))}</p>
        </div>
      ))}
    </section>
  )
}

/** One question to answer aloud. Nobody listens: the book's own line is the answer. */
export function Why({ why, lang }: { why: { question: string; quote: string }; lang: string }) {
  const t = useT(), [open, setOpen] = useState(false)
  return (
    <section className="stack" style={{ gap: 8 }} aria-labelledby="why">
      <h2 id="why" lang={lang}>{why.question}</h2>
      <p className="hint">{t('why.hint')}</p>
      {open ? null : <button className="btn" style={{ justifySelf: 'start' }} onClick={() => setOpen(true)}><Eye aria-hidden />{t('why.show')}</button>}
      <div role="status">{open && <ul className="points" lang={lang}><li><Check aria-hidden /><span><q>{why.quote}</q></span></li></ul>}</div>
    </section>
  )
}

/** Words that once went wrong, one at a time: hear yourself say it right, say it again, done. */
export function Slips({ pageId, slips, lang, sound }: { pageId: string; slips: Slip[]; lang: string; sound: Sound }) {
  const t = useT(), say = useSay()
  const [n, setN] = useState(0), [problem, setProblem] = useState('')
  if (!slips.length) return null
  const s = slips[n]
  const words = s?.text.split(s.word)
  async function done() {
    sound.stop(); setProblem('')
    try { await api(`/api/pages/${pageId}`, { method: 'PATCH', json: { action: 'said', slip: s.id } }); setN(n + 1) } catch (e) { setProblem(say(e)) }
  }
  return (
    <section className="stack" style={{ gap: 8 }} aria-labelledby="slips">
      <h2 id="slips">{t('slips.title')}</h2>
      {s ? <>
        <p className="hint">{t('slips.hint')}</p>
        <p className="book" lang={lang} style={{ color: 'var(--ink)', fontSize: '1.3rem' }}>{words.length > 1 ? <>{words[0]}<mark className="found">{s.word}</mark>{words.slice(1).join(s.word)}</> : s.text}</p>
        <span className="foot" style={{ justifyContent: 'flex-start' }}><PlayButton sound={sound} src={`/api/pages/${pageId}/sentences/${s.sentenceId}/audio?word=${s.at}`}>{t('slips.hear')}</PlayButton><button className="btn" onClick={() => void done()}><Check aria-hidden />{t('slips.done')}</button></span>
      </> : null}
      <p role="status" className={problem ? 'problem' : ''}>{problem || (!s && t('slips.finished'))}</p>
    </section>
  )
}
