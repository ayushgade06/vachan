'use client'
import { Mic, Square } from 'lucide-react'
import { useState } from 'react'
import { LANGUAGES, type Lang } from '@/lib/languages'
import { api, useSay, useT } from './client'
import { useMic, wavFile } from './useMic'

export function VoiceNote({ id, language, onOpen }: { id: string; language: Lang; onOpen: () => void }) {
  const t = useT(), say = useSay(), mic = useMic()
  const [lang, setLang] = useState(language)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState<{ text: string; bad?: boolean }>({ text: '' })
  async function record() {
    onOpen(); setStatus({ text: '' })
    try {
      await mic.start({ cut: 'whole', limit: 25, onCut: async (pcm) => {
        setBusy(true)
        const form = new FormData(); form.set('audio', wavFile(pcm)); form.set('language', lang)
        try { await api(`/api/listen/${id}/notes`, { method: 'POST', body: form }); setStatus({ text: t('listen.noteSent') }) } catch (e) { setStatus({ text: say(e), bad: true }) } finally { setBusy(false) }
      } })
    } catch (e) { setStatus({ text: say(e), bad: true }) }
  }
  return (
    <section className="stack" aria-labelledby="note-title">
      <div><h2 id="note-title">{t('listen.note')}</h2><p className="hint">{t('listen.noteHint')}</p></div>
      <label className="field" style={{ maxWidth: 320 }}><span>{t('listen.noteLanguage')}</span>
        <select value={lang} onChange={(e) => setLang(e.target.value as Lang)}>{Object.entries(LANGUAGES).map(([c, l]) => <option key={c} value={c}>{l.name}</option>)}</select>
      </label>
      {mic.state === 'on'
        ? <button className="btn solid rec" style={{ justifySelf: 'start' }} ref={mic.meter} onClick={mic.stop}><Square aria-hidden fill="currentColor" />{t('listen.noteStop')}</button>
        : <button className={`btn${busy ? ' busy' : ''}`} aria-busy={busy} disabled={busy || mic.state === 'asking'} style={{ justifySelf: 'start' }} onClick={() => void record()}><Mic aria-hidden />{t('listen.noteStart')}</button>}
      <p role="status" className={status.bad ? 'problem' : ''}>{status.text}</p>
    </section>
  )
}
