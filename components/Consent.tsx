'use client'
import { tag } from '@/lib/languages'
import { Mic, Square } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { PageView } from '@/lib/view'
import type { Pcm } from '@/lib/wav'
import { api, useSay, useT } from './client'
import { useMic, wavFile } from './useMic'

type Challenge = { token: string; phrase: string; words: string[] }

export function Consent({ page, onClose, onReady }: { page: PageView; onClose: () => void; onReady: () => void }) {
  const t = useT(), say = useSay(), mic = useMic()
  const dialog = useRef<HTMLDialogElement>(null)
  const [agreed, setAgreed] = useState(false)
  const [challenge, setChallenge] = useState<Challenge | null>(null)
  const [checking, setChecking] = useState(false)
  const [problem, setProblem] = useState('')
  const load = () => api<{ challenge: Challenge }>(`/api/voice?language=${page.language}`).then((r) => setChallenge(r.challenge)).catch((e) => setProblem(say(e)))
  useEffect(() => { dialog.current?.showModal(); void load() }, []) // eslint-disable-line

  async function check(pcm: Pcm) {
    setChecking(true)
    const form = new FormData()
    form.set('audio', wavFile(pcm)); form.set('pageId', page.id); form.set('token', challenge!.token); form.set('agreed', 'yes')
    try { await api('/api/voice/consent', { method: 'POST', body: form }); onReady() } catch (e) { setProblem(say(e)); void load() } finally { setChecking(false) }
  }
  async function record() {
    setProblem('')
    try { await mic.start({ cut: 1.5, once: true, limit: 27, onCut: (pcm) => void check(pcm) }) } catch (e) { setProblem(say(e)) }
  }
  return (
    <dialog ref={dialog} onClose={onClose} aria-labelledby="consent-title">
      <div className="stack">
        <h2 id="consent-title">{t('consent.title')}</h2>
        <p>{t('consent.lead')}</p>
        <p className="hint">{t('consent.deleted')}</p>
        <label className="choice"><input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} /><span>{t('consent.agree')}</span></label>
        {agreed && challenge && (
          <div className="stack" style={{ gap: 8 }}>
            <p>{t('consent.say')}</p>
            <p className="phrase" lang={tag(page.language)}>{challenge.phrase} <strong>{challenge.words.join(', ')}</strong></p>
          </div>
        )}
        {problem && <p className="problem" role="alert">{problem}</p>}
        <div className="foot">
          <button className="btn" onClick={() => dialog.current?.close()}>{t('app.cancel')}</button>
          {mic.state === 'on'
            ? <button className="btn solid rec" ref={mic.meter} onClick={mic.stop}><Square aria-hidden fill="currentColor" />{t('desk.stop')}</button>
            : <button className={`btn solid${checking ? ' busy' : ''}`} aria-busy={checking} disabled={!agreed || !challenge || checking || mic.state === 'asking'} onClick={() => void record()}><Mic aria-hidden />{checking ? t('consent.checking') : t('consent.record')}</button>}
        </div>
      </div>
    </dialog>
  )
}
