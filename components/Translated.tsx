'use client'
import { Languages } from 'lucide-react'
import { useState } from 'react'
import { LANGUAGES, tag, type Lang } from '@/lib/languages'
import { api, useSay, useT } from './client'

/** The page as text in another language. A screen reader reads it with that language's voice. */
export function Translated({ id, language, ui }: { id: string; language: Lang; ui: string }) {
  const t = useT(), say = useSay()
  const all = [['en-IN', 'English'], ...Object.entries(LANGUAGES).map(([code, l]) => [code, l.name])].filter(([code]) => code !== language)
  const [to, setTo] = useState(all.some(([c]) => c === `${ui}-IN`) ? `${ui}-IN` : 'en-IN')
  const [got, setGot] = useState<{ lang: string; text: string[] } | null>(null)
  const [busy, setBusy] = useState(false), [problem, setProblem] = useState('')
  async function read() {
    setBusy(true); setProblem(''); setGot(null)
    try { setGot({ lang: to, ...(await api<{ text: string[] }>(`/api/listen/${id}/translate`, { json: { language: to } })) }) } catch (e) { setProblem(say(e)) } finally { setBusy(false) }
  }
  return (
    <section className="stack" aria-labelledby="translated">
      <h2 id="translated">{t('translate.title')}</h2>
      <div className="foot" style={{ justifyContent: 'flex-start' }}>
        <select style={{ width: 'auto' }} aria-label={t('translate.title')} value={to} onChange={(e) => setTo(e.target.value)}>{all.map(([code, name]) => <option key={code} value={code} lang={tag(code)}>{name}</option>)}</select>
        <button className={`btn${busy ? ' busy' : ''}`} aria-busy={busy} disabled={busy} onClick={() => void read()}><Languages aria-hidden />{t(busy ? 'translate.working' : 'translate.start')}</button>
      </div>
      <p className={problem ? 'problem' : 'by'} role="status">{problem || (got ? t('translate.ai') : '')}</p>
      {got && <div className="now" lang={tag(got.lang)}>{got.text.map((x, i) => <p key={i}>{x}</p>)}</div>}
    </section>
  )
}
