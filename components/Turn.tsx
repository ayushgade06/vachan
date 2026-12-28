'use client'
import { BookOpen } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { api, useSay, useT } from './client'

export function Turn({ of }: { of: string }) {
  const t = useT(), say = useSay(), router = useRouter(), [busy, setBusy] = useState(false), [problem, setProblem] = useState('')
  async function read() {
    setBusy(true)
    try { const { pageId } = await api<{ pageId: string }>('/api/pages', { json: { turnOf: of } }); router.push(`/read/${pageId}`) } catch (e) { setProblem(say(e)); setBusy(false) }
  }
  return <><button className={`btn solid${busy ? ' busy' : ''}`} aria-busy={busy} disabled={busy} onClick={() => void read()}><BookOpen aria-hidden />{t('turn.read')}</button><p className="problem" role="status">{problem}</p></>
}
