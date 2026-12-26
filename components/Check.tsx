'use client'
import { tag } from '@/lib/languages'
import { BookOpen } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import type { PageView } from '@/lib/view'
import { api, ApiFailure, useSay, useT } from './client'

/** The photo beside the words it gave. Every sentence can be corrected before reading. */
export function Check({ initial }: { initial: PageView }) {
  const t = useT(), say = useSay(), router = useRouter()
  const [page, setPage] = useState(initial)
  const [status, setStatus] = useState('')
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)
  const lang = tag(page.language)

  useEffect(() => {
    if (page.status !== 'parsing') return
    let on = true, wait = 1200
    const ask = async () => {
      try { const next = await api<PageView>(`/api/pages/${page.id}`); if (on) { setProblem(''); setPage(next) }; if (next.status !== 'parsing') return } catch (e) { if (on) setProblem(say(e)); if (!(e instanceof ApiFailure && e.retryable)) return }
      if (on) setTimeout(ask, (wait = Math.min(5000, wait * 1.3)))
    }
    const id = setTimeout(ask, wait)
    return () => { on = false; clearTimeout(id) }
  }, [page.status, page.id, say])

  async function save(sentenceId: string, text: string, was: string) {
    if (text.trim() === was) return
    setStatus('')
    try { setPage(await api<PageView>(`/api/pages/${page.id}/sentences/${sentenceId}`, { method: 'PATCH', json: { text } })); setStatus(t('check.saved')); setProblem('') } catch (e) { setProblem(say(e)) }
  }
  async function start() {
    setBusy(true)
    try { await api(`/api/pages/${page.id}`, { method: 'PATCH', json: { action: 'start' } }); router.refresh() } catch (e) { setProblem(say(e)); setBusy(false) }
  }
  const pdf = page.photoType === 'application/pdf'
  return (
    <main className="check" id="main">
      <div className="top stack" style={{ gap: 8 }}>
        <h1 className="big">{t('check.title')}</h1>
        {page.status === 'review' && <p className="hint">{t('check.lead')}</p>}
      </div>
      <div className="photo" role="region" aria-label={t('check.photo')} tabIndex={0}>
        {page.hasPhoto && (pdf ? <a className="btn quiet" href={`/api/pages/${page.id}/photo`} target="_blank" rel="noreferrer">{t('check.photo')}</a> : <img src={`/api/pages/${page.id}/photo`} alt={t('check.photo')} style={{ width: '100%', minHeight: 320 }} />)}
      </div>
      <div>
        {page.status === 'parsing' && <p className="busy" style={{ paddingBottom: 14 }} role="status">{t('check.reading')}</p>}
        {page.status === 'failed' && <div className="stack"><p role="alert">{t('check.failed')}</p><Link className="btn solid" style={{ justifySelf: 'start' }} href="/">{t('app.home')}</Link></div>}
        {page.status === 'review' && (
          <ol lang={lang}>
            {page.sentences.map((s, i) => (
              <li key={s.id}><textarea className="input" rows={1} defaultValue={s.text} aria-label={t('check.sentence', { n: i + 1 })} maxLength={2000} onBlur={(e) => void save(s.id, e.target.value, s.text)} /></li>
            ))}
          </ol>
        )}
      </div>
      {page.status === 'review' && (
        <div className="dock">
          <p className={`say${problem ? ' problem' : ''}`} role="status">{problem || status}</p>
          <button className={`btn solid${busy ? ' busy' : ''}`} aria-busy={busy} disabled={busy} onClick={() => void start()}><BookOpen aria-hidden />{t('check.start')}</button>
        </div>
      )}
      {page.status === 'parsing' && problem && <p className="problem" role="alert">{problem}</p>}
    </main>
  )
}
