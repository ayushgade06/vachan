'use client'
import { Flag } from 'lucide-react'
import { useState } from 'react'
import { api, useSay, useT } from './client'

export function Report({ kind, target, name }: { kind: 'page' | 'club' | 'request'; target: string; name: string }) {
  const t = useT(), say = useSay(), [told, setTold] = useState('')
  return <><button className="btn quiet" disabled={told === t('report.sent')} aria-label={`${t('report.button')}: ${name}`} onClick={() => void api('/api/reports', { json: { kind, target } }).then(() => setTold(t('report.sent')), (e) => setTold(say(e)))}><Flag aria-hidden />{t('report.button')}</button><span role="status" className="hint">{told}</span></>
}
