'use client'
import { MessageCircleQuestionMark, PhoneOff } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { openCall } from './call'
import { useSay, useT } from './client'

/** Lets a listener ask about the page out loud. The helper answers from this page only. */
export function Ask({ path, onOpen }: { path: string; onOpen: () => void }) {
  const t = useT(), say = useSay()
  const [state, setState] = useState<'off' | 'opening' | 'listening' | 'speaking'>('off')
  const [told, setTold] = useState<{ text: string; bad?: boolean }>({ text: '' })
  const hangUp = useRef<(() => void) | null>(null), gone = useRef(false)
  useEffect(() => { gone.current = false; return () => { gone.current = true; hangUp.current?.() } }, [])
  async function begin() {
    onOpen(); setTold({ text: '' }); setState('opening')
    try {
      const end = await openCall(path, (s) => {
        if (s !== 'ended' && s !== 'lost') return setState(s)
        hangUp.current = null; setState('off')
        if (s === 'ended') setTold({ text: t('ask.ended') })
      })
      if (gone.current) return end()
      hangUp.current = end
      setState((s) => (s === 'opening' ? 'listening' : s))
    } catch (e) { setState('off'); setTold({ text: say(e), bad: true }) }
  }
  const on = state === 'listening' || state === 'speaking'
  return (
    <section className="stack" aria-labelledby="ask-title">
      <div><h2 id="ask-title">{t('ask.title')}</h2><p className="hint">{t('ask.hint')}</p></div>
      <button className={`btn${on ? ' solid rec' : state === 'opening' ? ' busy' : ''}`} aria-busy={state === 'opening'} disabled={state === 'opening'} style={{ justifySelf: 'start' }} onClick={() => (on ? hangUp.current?.() : void begin())}>
        {on ? <PhoneOff aria-hidden /> : <MessageCircleQuestionMark aria-hidden />}{t(on ? 'ask.stop' : 'ask.start')}
      </button>
      {/* Not announced: a screen reader would talk over the helper, and into the microphone. */}
      {state !== 'off' && <p>{t(`ask.${state}`)}</p>}
      <p role="status" className={told.bad ? 'problem' : ''}>{told.text}</p>
    </section>
  )
}
