'use client'
import { KeyRound, LogOut, Mail } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { api, useSay, useT } from './client'

export function Account({ signedIn, can }: { signedIn: boolean; can: boolean }) {
  const t = useT(), say = useSay(), router = useRouter()
  const [step, setStep] = useState<'email' | 'code' | 'keep'>('email'), [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false), [problem, setProblem] = useState(''), [sure, setSure] = useState(false)
  async function run<T>(call: () => Promise<T>, then: (r: T) => void) {
    setBusy(true); setProblem('')
    try { then(await call()) } catch (e) { setProblem(say(e)) } finally { setBusy(false) }
  }
  const home = () => { router.push('/'); router.refresh() }
  const send = () => run(() => api('/api/account', { json: { email } }), () => setStep('code'))
  const finish = (json: object) => run(() => api<{ ask?: boolean }>('/api/account', { method: 'PUT', json }), (r) => (r.ask ? setStep('keep') : home()))
  return (
    <>
      <p className={problem ? 'problem' : 'sr'} role="status">{problem}</p>
      {signedIn ? (
        <div className="stack"><p>{t('account.in')}</p>
          <button className="btn" style={{ justifySelf: 'start' }} disabled={busy} onClick={() => void run(() => api('/api/account', { method: 'DELETE' }), home)}><LogOut aria-hidden />{t('account.out')}</button></div>
      ) : !can ? <p>{t('error.code_unsent')}</p> : step === 'email' ? (
        <form key="email" className="stack" onSubmit={(e) => { e.preventDefault(); void send() }}>
          <p>{t('account.lead')}</p>
          <label className="field"><span>{t('account.email')}</span><input className="input" type="email" required maxLength={200} autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /><small>{t('account.emailHint')}</small></label>
          <button className={`btn solid${busy ? ' busy' : ''}`} aria-busy={busy} disabled={busy} style={{ justifySelf: 'start' }}><Mail aria-hidden />{t('account.send')}</button>
        </form>
      ) : step === 'code' ? (
        <form key="code" className="stack" onSubmit={(e) => { e.preventDefault(); void finish({ email, code: new FormData(e.currentTarget).get('code') }) }}>
          <p>{t('account.sent', { email })}</p>
          <label className="field"><span>{t('account.code')}</span><input className="input" name="code" required autoFocus inputMode="numeric" pattern="[0-9 ]{6,8}" maxLength={8} autoComplete="one-time-code" style={{ maxWidth: 200, letterSpacing: '0.2em' }} /></label>
          <span className="foot" style={{ justifyContent: 'flex-start' }}><button className={`btn solid${busy ? ' busy' : ''}`} aria-busy={busy} disabled={busy}><KeyRound aria-hidden />{t('account.enter')}</button><button type="button" className="btn quiet" disabled={busy} onClick={() => setStep('email')}>{t('account.resend')}</button></span>
        </form>
      ) : (
        <div className="stack">
          <h2>{t('account.keep')}</h2><p>{t('account.keepHint')}</p>
          <span className="foot" style={{ justifyContent: 'flex-start' }}><button className="btn solid" disabled={busy} autoFocus onClick={() => void finish({ keep: true })}>{t('account.keepYes')}</button><button className="btn" disabled={busy} onClick={() => void finish({ keep: false })}>{t('account.keepNo')}</button></span>
        </div>
      )}
      <section className="stack" aria-labelledby="forever" style={{ gap: 8, borderTop: '1px solid var(--line)', paddingTop: 24 }}>
        <h2 id="forever">{t('account.delete')}</h2>
        <p className="hint">{t('account.deleteHint')}</p>
        {sure ? <span className="foot" style={{ justifyContent: 'flex-start' }}><button className="btn" autoFocus onClick={() => setSure(false)}>{t('app.cancel')}</button><button className="btn danger" disabled={busy} onClick={() => void run(() => api('/api/account?forever', { method: 'DELETE' }), home)}>{t('account.deleteYes')}</button></span>
          : <button className="btn quiet danger" style={{ justifySelf: 'start', marginLeft: -12 }} onClick={() => setSure(true)}>{t('account.delete')}</button>}
      </section>
    </>
  )
}
