'use client'
import { Bell, BellOff } from 'lucide-react'
import { useEffect, useState } from 'react'
import { api, useSay, useT } from './client'

/** The evening reminder. The browser is asked for permission only after this button is pressed. */
export function Reminder({ vapid, ui }: { vapid: string; ui: string }) {
  const t = useT(), say = useSay()
  const [state, setState] = useState<'?' | 'off' | 'on' | 'none' | 'iphone'>('?'), [busy, setBusy] = useState(false), [problem, setProblem] = useState('')
  useEffect(() => {
    if (!('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window)) return setState(/iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) ? 'iphone' : 'none')
    void navigator.serviceWorker.getRegistration().then((r) => r?.pushManager.getSubscription()).then((s) => setState(s ? 'on' : 'off'), () => setState('off'))
  }, [])
  async function run(work: () => Promise<void>) { setBusy(true); setProblem(''); try { await work() } catch (e) { setProblem(Notification.permission === 'denied' ? t('remind.blocked') : say(e)) } finally { setBusy(false) } }
  const on = () => run(async () => {
    if ((await Notification.requestPermission()) !== 'granted') return setProblem(t('remind.blocked'))
    await navigator.serviceWorker.register('/sw.js')
    const s = await (await navigator.serviceWorker.ready).pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: vapid })
    try { await api('/api/reminders', { json: { ...s.toJSON(), ui } }) } catch (e) { await s.unsubscribe(); throw e }
    setState('on')
  })
  const off = () => run(async () => {
    const s = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription()
    if (s) { await api('/api/reminders', { method: 'DELETE', json: { endpoint: s.endpoint } }); await s.unsubscribe() }
    setState('off')
  })
  return (
    <section className="stack" aria-labelledby="remind" style={{ gap: 8 }}>
      <h2 id="remind">{t('remind.title')}</h2>
      <p>{t('remind.lead')}</p>
      <p role="status" className={problem ? 'problem' : ''}>{problem || (state === 'on' ? t('remind.isOn') : state === 'iphone' ? t('remind.iphone') : state === 'none' ? t('remind.none') : '')}</p>
      {state === 'off' && <><button className={`btn${busy ? ' busy' : ''}`} aria-busy={busy} disabled={busy} style={{ justifySelf: 'start' }} onClick={() => void on()}><Bell aria-hidden />{t('remind.on')}</button><p className="hint">{t('remind.iphone')}</p></>}
      {state === 'on' && <button className="btn" disabled={busy} style={{ justifySelf: 'start' }} onClick={() => void off()}><BellOff aria-hidden />{t('remind.off')}</button>}
    </section>
  )
}
