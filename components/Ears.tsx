'use client'
import { CircleAlert, CircleCheck } from 'lucide-react'
import { useEffect, useState } from 'react'
import { api, useSay, useT } from './client'

/** A second pair of ears: anyone with the link can say which sentence is wrong, or that all of it is right. */
export function Ears({ id, sentence, text, lang, heard }: { id: string; sentence: number; text: string; lang: string; heard: boolean }) {
  const t = useT(), say = useSay()
  const [status, setStatus] = useState<{ text: string; bad?: boolean }>({ text: '' })
  useEffect(() => setStatus({ text: '' }), [id])
  const send = (json: object, done: string) => api(`/api/listen/${id}/ears`, { json }).then(() => setStatus({ text: done }), (e) => setStatus({ text: say(e), bad: true }))
  return (
    <section className="stack" aria-labelledby="ears">
      <div><h2 id="ears">{t('ears.title')}</h2><p className="hint">{t('ears.hint')}</p></div>
      <p className="by">{t('ears.now', { n: sentence + 1 })} <span lang={lang}>{text}</span></p>
      <div className="foot" style={{ justifyContent: 'flex-start' }}>
        <button className="btn" onClick={() => void send({ sentence }, t('ears.markedDone', { n: sentence + 1 }))}><CircleAlert aria-hidden />{t('ears.mark')}</button>
        {heard && <button className="btn" onClick={() => void send({}, t('ears.rightDone'))}><CircleCheck aria-hidden />{t('ears.right')}</button>}
      </div>
      <p role="status" className={status.bad ? 'problem' : ''}>{status.text}</p>
    </section>
  )
}
