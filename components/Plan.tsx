'use client'
import { CalendarPlus, Flag } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useState, type FormEvent } from 'react'
import { calendar } from '@/lib/calendar'
import { hours, type Plan } from '@/lib/plan'
import { api, useSay, useT } from './client'
import { download } from './download'

export type PlanView = { plan: Plan | null; day: string; time: string; left: number; fresh: 'newYear' | 'monday' | null; first: string; last: string }

/** One book, one last day, one hour. It stands at the top of the shelf. */
export function PlanCard({ plan, day, time, left, fresh, first, last }: PlanView) {
  const t = useT(), say = useSay(), router = useRouter()
  const [open, setOpen] = useState(false), [busy, setBusy] = useState(false), [problem, setProblem] = useState('')
  async function send(method: 'PUT' | 'DELETE', json?: object) {
    setBusy(true); setProblem('')
    try { await api('/api/plan', { method, json: json ?? {} }); setOpen(false); router.refresh() } catch (e) { setProblem(say(e)) } finally { setBusy(false) }
  }
  const save = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); void send('PUT', Object.fromEntries(new FormData(e.currentTarget))) }
  const file = () => {
    const h = hours(plan!)
    download(calendar([h.first], `${plan!.after ? `${plan!.after}: ` : ''}${plan!.title}`, location.origin, h.last), 'vachan-plan.ics')
  }
  const live = plan && left > 0
  return (
    <div className="plan stack">
      {live && !open && (
        <>
          <p className="habit"><Flag aria-hidden /><span>{t('plan.goal', { title: plan.title, day })} <b>{t('plan.left', { n: left })}</b><br /><span className="hint">{plan.after ? t('plan.when', { after: plan.after, time }) : t('plan.at', { time })}</span></span></p>
          <span className="foot" style={{ justifyContent: 'flex-start' }}>
            <button className="btn" onClick={file}><CalendarPlus aria-hidden />{t('plan.calendar')}</button>
            <button className="btn quiet" onClick={() => setOpen(true)}>{t('plan.change')}</button>
            <button className="btn quiet" disabled={busy} onClick={() => void send('DELETE')}>{t('plan.remove')}</button>
          </span>
        </>
      )}
      {!live && !open && <p>{fresh && <>{t(`plan.${fresh}`)} </>}<button className="btn quiet" onClick={() => setOpen(true)}><Flag aria-hidden />{t('plan.make')}</button></p>}
      {open && (
        <form className="panel stack" onSubmit={save} aria-label={t('plan.make')}>
          <label className="field"><span>{t('club.bookTitle')}</span><input className="input" name="title" required maxLength={120} defaultValue={plan?.title} autoFocus /></label>
          <label className="field"><span>{t('plan.by')}</span><input className="input" name="by" type="date" required min={first} max={last} defaultValue={live ? plan.by : undefined} /></label>
          <label className="field"><span>{t('plan.hour')}</span><input className="input" name="at" type="time" required defaultValue={plan?.at ?? '20:30'} /></label>
          <label className="field"><span>{t('plan.after')}</span><input className="input" name="after" maxLength={40} defaultValue={plan?.after} /><small>{t('plan.afterHint')}</small></label>
          <span className="foot" style={{ justifyContent: 'flex-start' }}><button className="btn solid" disabled={busy}>{t('plan.save')}</button><button type="button" className="btn quiet" onClick={() => setOpen(false)}>{t('app.cancel')}</button></span>
        </form>
      )}
      {problem && <p className="problem" role="alert">{problem}</p>}
    </div>
  )
}
