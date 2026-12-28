'use client'
import { Flag, Trash2 } from 'lucide-react'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { api, useSay, useT } from './client'
import { MyName } from './NewClub'

type Talk = { open: false } | { open: true; host: boolean; reader: boolean; told: boolean; comments: { id: string; text: string; name: string | null; mine: boolean }[]; retellings: { text: string; name: string | null; mine: boolean }[] }

/** The talk about one club page. The server sends nothing until this member has finished the page. */
export function Thread({ page, hear, name }: { page: string; hear: string; name: string }) {
  const t = useT(), say = useSay()
  const [talk, setTalk] = useState<Talk | null>(null), [problem, setProblem] = useState(''), [told, setTold] = useState('')
  useEffect(() => { api<Talk>(`/api/club-pages/${page}`).then(setTalk, (e) => setProblem(say(e))) }, [page, say])
  const send = async (form: HTMLFormElement, action: 'say' | 'retell') => {
    setProblem('')
    try { setTalk(await api<Talk>(`/api/club-pages/${page}`, { json: { action, ...Object.fromEntries(new FormData(form)) } })); form.reset() } catch (e) { setProblem(say(e)) }
  }
  const remove = (comment: string) => api<Talk>(`/api/club-pages/${page}`, { json: { action: 'remove', comment } }).then(setTalk, (e) => setProblem(say(e)))
  const report = (target: string) => api('/api/reports', { json: { kind: 'comment', target } }).then(() => setTold(t('report.sent')), (e) => setProblem(say(e)))
  return (
    <div className="thread stack">
      <p className={problem ? 'problem' : 'hint'} role="status">{problem || told}</p>
      {talk && !talk.open && <p>{t('talk.closed')} <Link href={hear}>{t('talk.hear')}</Link></p>}
      {talk?.open && <>
        {talk.told ? (
          <section className="stack" style={{ gap: 8 }}>
            <h4>{t('talk.retellings')}</h4>
            <ul className="said">{talk.retellings.map((r, i) => <li key={i}><b>{r.name}</b><span>{r.text}</span></li>)}</ul>
          </section>
        ) : talk.reader ? <p className="hint">{t('talk.tellFirst')}</p> : (
          <form className="stack" style={{ gap: 8 }} onSubmit={(e) => { e.preventDefault(); void send(e.currentTarget, 'retell') }}>
            <label className="field"><span>{t('talk.retell')}</span><textarea className="input" name="text" required minLength={15} maxLength={500} rows={2} /><small>{t('talk.retellHint')}</small></label>
            <MyName name={name} />
            <button className="btn" style={{ justifySelf: 'start' }}>{t('talk.retellSend')}</button>
          </form>
        )}
        {talk.comments.length > 0 && <ul className="said">{talk.comments.map((c) => (
          <li key={c.id}><b>{c.name}</b><span>{c.text}</span>
            <span className="tools">
              {(c.mine || talk.host) && <button className="btn quiet" onClick={() => void remove(c.id)} aria-label={`${t('talk.remove')}: ${c.text.slice(0, 40)}`}><Trash2 aria-hidden /></button>}
              {!c.mine && <button className="btn quiet" onClick={() => void report(c.id)} aria-label={`${t('report.button')}: ${c.text.slice(0, 40)}`}><Flag aria-hidden /></button>}
            </span></li>
        ))}</ul>}
        <form className="stack" style={{ gap: 8 }} onSubmit={(e) => { e.preventDefault(); void send(e.currentTarget, 'say') }}>
          <label className="field"><span>{t('talk.say')}</span><textarea className="input" name="text" required maxLength={500} rows={2} /></label>
          {talk.told && <MyName name={name} />}
          <button className="btn" style={{ justifySelf: 'start' }}>{t('talk.send')}</button>
        </form>
      </>}
    </div>
  )
}
