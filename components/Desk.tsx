'use client'
import { tag } from '@/lib/languages'
import { ListChecks, Mic, Play, Square } from 'lucide-react'
import Link from 'next/link'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { Key } from '@/lib/i18n-client'
import type { MarkView, PageView, SentenceView } from '@/lib/view'
import type { Pcm } from '@/lib/wav'
import { api, ApiFailure, useSay, useSound, useT } from './client'
import { MarkCard, SentenceCard } from './Cards'
import { Consent } from './Consent'
import { useMic, wavFile, willAsk } from './useMic'

type Reply = { offPage: boolean; cursor: number; ink: { sentenceId: string; word: number; s: number; e: number }[]; page: PageView }
type Job = { id: string; sequence: number; file: File; sentenceId?: string }
type Card = { kind: 'mark' | 'sentence' | 'again'; id: string } | null

export function Desk({ initial, askAbout }: { initial: PageView; askAbout: string | null }) {
  const t = useT(), say = useSay(), sound = useSound(), mic = useMic()
  const [page, setPage] = useState(initial)
  const [ink, setInk] = useState<Map<string, { at: number; d: number }>>(new Map())
  const [waiting, setWaiting] = useState(0)
  const [failed, setFailed] = useState('')
  const [note, setNote] = useState<{ text: string; bad?: boolean; mic?: boolean } | null>(null)
  const [priming, setPriming] = useState<(() => void) | null>(null)
  const [card, setCard] = useState<Card>(null)
  const [consent, setConsent] = useState<string | null>(null)
  const [repairing, setRepairing] = useState(false)
  const queue = useRef<Job[]>([]), pumping = useRef(false), sequence = useRef(Date.now() % 1_000_000_000)
  const live = useRef(page); live.current = page
  const lang = tag(page.language)

  const flat = useMemo(() => page.sentences.flatMap((s) => s.words.map((_, w) => ({ s: s.id, w }))), [page.sentences])
  const here = flat[page.cursor]
  const read = page.sentences.filter((s) => s.states.every((x) => x !== null)).length
  const allRead = read === page.sentences.length
  const marks = page.marks

  /* ---- Sending: one stretch at a time, in order, and nothing is dropped until the server has it ---- */
  const pump = useCallback(async () => {
    if (pumping.current) return
    pumping.current = true
    setFailed('')
    while (queue.current.length) {
      const job = queue.current[0]
      let reply: Reply | null = null
      for (let attempt = 0; !reply; attempt++) {
        const form = new FormData()
        form.set('audio', job.file); form.set('clientId', job.id); form.set('sequence', String(job.sequence))
        if (job.sentenceId) form.set('sentenceId', job.sentenceId)
        try { reply = await api<Reply>(`/api/pages/${initial.id}/segments`, { method: 'POST', body: form }) } catch (e) {
          const f = e as ApiFailure
          if (f.retryable && attempt < 3) { await new Promise((r) => setTimeout(r, 700 * 2 ** attempt)); continue }
          if (f.retryable || f.code === 'limit') { setFailed(say(e)); pumping.current = false; return } // still in the queue
          queue.current.shift(); setWaiting(queue.current.length)
          setNote({ text: say(e), bad: true })
          break
        }
      }
      if (!reply) continue
      queue.current.shift(); setWaiting(queue.current.length)
      setNote(reply.offPage ? { text: t('desk.offPage'), bad: true } : null)
      setInk(inkFor(live.current, reply))
      setPage(reply.page)
      if (job.sentenceId) {
        const left = reply.page.marks.find((m) => m.sentenceId === job.sentenceId)
        setCard(left ? { kind: 'mark', id: left.id } : { kind: 'sentence', id: job.sentenceId })
      }
    }
    pumping.current = false
  }, [initial.id, say, t])
  const send = useCallback((pcm: Pcm, sentenceId?: string) => {
    queue.current.push({ id: crypto.randomUUID(), sequence: sequence.current++, file: wavFile(pcm), sentenceId })
    setWaiting(queue.current.length)
    void pump()
  }, [pump])
  useEffect(() => { const go = () => void pump(); addEventListener('online', go); return () => removeEventListener('online', go) }, [pump])
  useEffect(() => {
    if (!waiting && mic.state === 'off') return
    const hold = (e: BeforeUnloadEvent) => e.preventDefault()
    addEventListener('beforeunload', hold); return () => removeEventListener('beforeunload', hold)
  }, [waiting, mic.state])
  useEffect(() => { if (!ink.size) return; const id = setTimeout(() => setInk(new Map()), 2400); return () => clearTimeout(id) }, [ink])

  // A listener said this sentence is wrong: the address names it, and its card opens.
  useEffect(() => { const id = location.hash.slice(1); if (initial.sentences.some((s) => s.id === id)) setCard({ kind: 'sentence', id }) }, [initial.sentences])

  /* ---- Reading ---- */
  const listen = useCallback(async (sentenceId?: string) => {
    sound.stop(); setNote(null); setPriming(null)
    setCard(sentenceId ? { kind: 'again', id: sentenceId } : null)
    const slow = setTimeout(() => setNote({ text: t('desk.micSlow') }), 5000)
    try {
      await mic.start({ cut: sentenceId ? 1.1 : 0.45, once: !!sentenceId, onCut: (pcm) => send(pcm, sentenceId) })
      setNote(null)
    } catch (e) { setNote({ text: say(e), bad: true, mic: true }); setCard(null) } finally { clearTimeout(slow) }
  }, [mic, say, send, sound, t])
  const begin = useCallback(async (sentenceId?: string) => {
    if (await willAsk()) { setCard(null); setPriming(() => () => void listen(sentenceId)) } else void listen(sentenceId)
  }, [listen])
  // The last word has been read: the page ends the recording itself.
  useEffect(() => { if (mic.state === 'on' && !card && allRead && page.cursor >= flat.length) mic.stop() }, [allRead, page.cursor, flat.length, mic, card])
  // Cards open only once the reader has stopped, never in the middle of a sentence.
  const was = useRef(false)
  useEffect(() => {
    const active = mic.state !== 'off' || waiting > 0
    if (was.current && !active && !failed && !card && marks[0]) setCard({ kind: 'mark', id: marks[0].id })
    was.current = active
  }, [mic.state, waiting, failed, card, marks])

  /* ---- Settling a mark ---- */
  const settle = useCallback(async (mark: MarkView, action: 'keep' | 'page_error' | 'repair', text?: string) => {
    setNote(null)
    if (action === 'repair') setRepairing(true)
    try {
      const next = await api<PageView>(`/api/mismatches/${mark.id}/resolve`, { json: { action, text } })
      setPage(next)
      if (action === 'repair') setCard({ kind: 'sentence', id: mark.sentenceId })
      else {
        const at = marks.findIndex((m) => m.id === mark.id)
        const following = next.marks[Math.min(at, next.marks.length - 1)]
        setCard(following ? { kind: 'mark', id: following.id } : null)
      }
    } catch (e) {
      if (e instanceof ApiFailure && e.code === 'consent') setConsent(mark.id)
      else setNote({ text: say(e), bad: true })
    } finally { setRepairing(false) }
  }, [marks, say])
  async function endHere() {
    try { setPage(await api<PageView>(`/api/pages/${page.id}`, { method: 'PATCH', json: { action: 'endHere' } })) } catch (e) { setNote({ text: say(e), bad: true }) }
  }

  /* ---- Placing notes in the margin beside their line, without overlaps ---- */
  const sheet = useRef<HTMLDivElement>(null), margin = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const place = () => {
      const top = margin.current!.getBoundingClientRect().top
      let free = 0
      margin.current!.querySelectorAll<HTMLElement>('[data-for]').forEach((el) => {
        const anchor = sheet.current!.querySelector<HTMLElement>(`[data-id="${el.dataset.for}"]`)
        const y = Math.max(free, (anchor?.getClientRects()[0]?.top ?? top) - top)
        el.style.setProperty('--y', `${Math.round(y)}px`)
        free = y + el.offsetHeight + 8
      })
    }
    place()
    if (card && innerWidth >= 1080) margin.current!.querySelector('.card')?.scrollIntoView({ block: 'nearest' })
    const watch = new ResizeObserver(place)
    watch.observe(sheet.current!)
    return () => watch.disconnect()
  }, [page, card])
  // Keep the line being read in the comfortable middle of the screen.
  useEffect(() => {
    if (mic.state !== 'on') return
    const el = sheet.current!.querySelector('.here, .s.focus')
    const y = el?.getBoundingClientRect().top ?? 0
    if (y > innerHeight * 0.58 || y < 60) el?.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }, [page.cursor, mic.state, card])
  useEffect(() => {
    if (!card || card.kind === 'again') return
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('dialog[open]')) setCard(null) }
    addEventListener('keydown', esc); return () => removeEventListener('keydown', esc)
  }, [card])

  const mark = card?.kind === 'mark' ? marks.find((m) => m.id === card.id) : undefined
  const picked = card && card.kind !== 'mark' ? page.sentences.find((s) => s.id === card.id) : mark && page.sentences.find((s) => s.id === mark.sentenceId)
  const paragraphs = useMemo(() => {
    const out: SentenceView[][] = []
    for (const s of page.sentences) (out.at(-1)?.[0].paragraph === s.paragraph ? out.at(-1)! : (out.push([]), out.at(-1)!)).push(s)
    return out
  }, [page.sentences])
  const busy = mic.state !== 'off' || waiting > 0
  const again = card?.kind === 'again'

  return (
    <main className="desk" id="main">
      <div>
        {askAbout && read === 0 && !busy && (
          <p className="credit" style={{ alignItems: 'center' }}><span>{t('recall.previous')}</span><Link className="btn" href={`/read/${askAbout}/recall?next=${page.id}`}>{t('recall.title')}</Link></p>
        )}
        <h1 className="credit"><span lang={lang}><b>{page.title || t('check.photo')}</b>{page.author && `, ${page.author}`}</span></h1>
        <div className="sheet book" lang={lang} ref={sheet}>
          {paragraphs.map((list) => (
            <p key={list[0].id}>
              {list.map((s) => (
                <Sentence key={s.id} s={s} n={page.sentences.indexOf(s) + 1} ink={ink} here={here?.s === s.id && !again && !allRead && (busy || read > 0) ? here.w : -1}
                  marks={marks.filter((m) => m.sentenceId === s.id)} open={mark?.id} dim={again && picked?.id !== s.id} focus={again && picked?.id === s.id}
                  pickable={!busy && !s.given} onMark={(id) => { if (!busy) setCard({ kind: 'mark', id }) }} onPick={() => setCard({ kind: 'sentence', id: s.id })} />
              ))}
            </p>
          ))}
        </div>
      </div>

      <aside className="margin" ref={margin} aria-label={t('mark.list')}>
        {!card && marks.map((m) => (
          <button key={m.id} className="note" data-for={m.id} disabled={busy} onClick={() => setCard({ kind: 'mark', id: m.id })}>
            {m.heard && m.verdict !== 'page_error' ? <>{t('mark.heard')} <b lang={lang}>{m.heard}</b></> : t(`mark.${m.verdict}` as Key)}
          </button>
        ))}
        {mark && picked && !consent && (
          <MarkCard key={mark.id} mark={mark} page={page} sentence={picked} sound={sound} repairing={repairing} onClose={() => setCard(null)}
            onAgain={() => void begin(picked.id)} onSettle={(a, x) => void settle(mark, a, x)} problem={note?.bad ? note.text : ''} />
        )}
        {picked && card?.kind !== 'mark' && (
          <SentenceCard key={picked.id + card!.kind} pageId={page.id} sentence={picked} sound={sound} recording={again} checking={again && waiting > 0} lang={lang}
            onClose={() => { if (again) mic.cancel(); setCard(null) }} onAgain={() => void begin(picked.id)} onNext={marks[0] ? () => setCard({ kind: 'mark', id: marks[0].id }) : undefined} />
        )}
      </aside>

      <div className="dock">
        <p className={`say${failed || (note?.bad && !mark) ? ' problem' : ''}`} role="status">
          {priming ? t('desk.askMic') : failed ? `${failed} ${t('desk.unsent')}` : note && !mark ? note.text : mic.state === 'asking' ? '' : mic.state === 'on' ? t(again ? 'again.ready' : marks.length ? 'desk.marksLater' : 'desk.listening') : waiting ? t('desk.catching') : allRead && !marks.length ? t('desk.clean') : read ? `${t('desk.progress', { n: read, total: page.sentences.length })}${marks.length && !card ? `. ${t('desk.marksHint')}` : ''}` : ''}
        </p>
        <div className="row">
          {priming ? (
            <><button className="btn" onClick={() => setPriming(null)}>{t('app.cancel')}</button><button className="btn solid" autoFocus onClick={priming}><Mic aria-hidden />{t('desk.allowMic')}</button></>
          ) : mic.state === 'on' ? (
            <>{failed && <button className="btn" onClick={() => void pump()}>{t('app.retry')}</button>}<button className="btn solid rec" ref={mic.meter} onClick={mic.stop}><Square aria-hidden fill="currentColor" />{t('desk.stop')}</button></>
          ) : failed ? (
            <button className="btn solid" onClick={() => void pump()}>{t('app.retry')}</button>
          ) : mic.state === 'asking' ? (
            <button className="btn solid busy" aria-busy disabled><Mic aria-hidden />{t('desk.allowMic')}</button>
          ) : waiting ? (
            <button className="btn solid busy" aria-busy disabled>{t('desk.catching')}</button>
          ) : allRead && !marks.length ? (
            <><Link className="btn quiet" href={`/read/${page.id}/publish`}>{t('desk.publish')}</Link><Link className="btn solid" href={`/read/${page.id}/recall`}>{t('desk.recall')}</Link></>
          ) : (
            <>
              {note?.mic && <Link className="btn" href="/example"><Play aria-hidden />{t('home.example')}</Link>}
              {read > 0 && !allRead && <button className="btn quiet" title={t('desk.endHereHint')} onClick={() => void endHere()}>{t('desk.endHere')}</button>}
              {marks.length > 0 && <button className={`btn${allRead ? ' solid' : ''}`} onClick={() => setCard({ kind: 'mark', id: marks[0].id })}><ListChecks aria-hidden />{marks.length === 1 ? t('desk.oneMark') : t('desk.marks', { n: marks.length })}</button>}
              {!allRead && <button className="btn solid" onClick={() => void begin()}><Mic aria-hidden />{read || page.cursor ? t('desk.resume') : t('desk.start')}</button>}
            </>
          )}
        </div>
      </div>
      {consent && <Consent page={page} onClose={() => setConsent(null)} onReady={() => { const m = marks.find((x) => x.id === consent); setConsent(null); if (m) void settle(m, 'repair') }} />}
    </main>
  )
}

/** When each word fills: its own place in the recording, squeezed so a long stretch still finishes in about a second and a half. */
function inkFor(before: PageView, r: Reply) {
  const out = new Map<string, { at: number; d: number }>()
  if (!r.ink.length) return out
  const t0 = Math.min(...r.ink.map((w) => w.s)), t1 = Math.max(...r.ink.map((w) => w.e))
  const k = Math.min(1, 1.5 / Math.max(0.1, t1 - t0)) * 1000
  const timed = new Map(r.ink.map((w) => [`${w.sentenceId}:${w.word}`, w]))
  let last = 0
  for (const s of r.page.sentences) {
    const old = before.sentences.find((x) => x.id === s.id)
    s.states.forEach((st, i) => {
      const w = timed.get(`${s.id}:${i}`)
      if (!w && (!st || old?.states[i])) return
      const at = w ? (w.s - t0) * k : last // a word without a time follows its neighbour
      const d = w ? Math.max(70, (w.e - w.s) * k) : 70
      last = at + d
      out.set(`${s.id}:${i}`, { at, d })
    })
  }
  return out
}

function Sentence({ s, n, ink, here, marks, open, dim, focus, pickable, onMark, onPick }: {
  s: SentenceView; n: number; ink: Map<string, { at: number; d: number }>; here: number; marks: MarkView[]; open?: string; dim: boolean; focus: boolean; pickable: boolean; onMark: (id: string) => void; onPick: () => void
}) {
  const t = useT()
  const done = s.states.some((x) => x !== null)
  const can = pickable && done
  return (
    <span className={`s${dim ? ' dim' : ''}${focus ? ' focus' : ''}${can ? ' pick' : ''}`} data-id={s.id} onClick={can ? onPick : undefined}>
      {s.words.map((w, i) => {
        const here_ = i === here ? ' here' : ''
        const extra = marks.filter((m) => m.word === i && m.verdict === 'extra')
        const m = marks.find((x) => x.word === i && x.verdict !== 'extra')
        const run = ink.get(`${s.id}:${i}`)
        const label = (x: MarkView) => { const what = t(`mark.${x.verdict}` as Key); return `${x.page} ${what}${x.heard ? `${/\p{P}$/u.test(what) ? '' : '.'} ${t('mark.heard')} ${x.heard}` : ''}`.trim() }
        const hit = (x: MarkView) => (e: React.MouseEvent) => { e.stopPropagation(); onMark(x.id) }
        return (
          <span key={i}>
            {extra.map((x) => <button key={x.id} className="mk extra" data-id={x.id} aria-expanded={open === x.id} aria-label={label(x)} onClick={hit(x)} />)}
            {m && !run ? (
              <button className={`mk ${m.verdict}${here_}`} data-id={m.id} aria-expanded={open === m.id} aria-label={label(m)} onClick={hit(m)}>{w}</button>
            ) : (
              <span className={`w${s.states[i] ? ' ok' : ''}${run ? ' inking' : ''}${here_}`} data-id={m?.id} style={run ? { ['--at' as string]: `${run.at | 0}ms`, ['--d' as string]: `${run.d | 0}ms` } : undefined}>{w}</span>
            )}{' '}
          </span>
        )
      })}
      {can && <button className="s-btn" onClick={(e) => { e.stopPropagation(); onPick() }}>{t('desk.sentence', { n })}</button>}
    </span>
  )
}
