'use client'
import { tag } from '@/lib/languages'
import { AudioLines, Check, Copy, Download, Headphones, History, MessageCircle, Share2, X } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import type { WordNote } from '@/lib/db'
import type { Lang } from '@/lib/languages'
import { api, useSay, useSound, useT } from './client'
import { Card } from './Card'
import { PlayButton } from './Cards'

export type Note = { id: string; text: string; translated: string | null; language: string }

export function Publish(p: { id: string; language: Lang; sentences: number; repaired: number; recap: boolean; publicId: string | null; notes: Note[]; voice: boolean; nextSample: string | null; lines: string[]; book: string; author: string; listed: boolean; name: string; marks: { sentence: number; id: string; text: string }[]; turns: string[]; asked: string | null }) {
  const t = useT(), say = useSay(), router = useRouter(), sound = useSound()
  const [title, setTitle] = useState<string | null>(null)
  const [reader, setReader] = useState(p.name)
  const [listed, setListed] = useState(p.listed), [marks, setMarks] = useState(p.marks), [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const [done, setDone] = useState(p.publicId)
  const [voice, setVoice] = useState(p.voice)
  const [gone, setGone] = useState(false)
  const [copied, setCopied] = useState(false)
  const [notes, setNotes] = useState(p.notes)
  const [origin, setOrigin] = useState('')
  const [canShare, setCanShare] = useState(false)
  const [picture, setPicture] = useState<string | null>(null)
  const [words, setWords] = useState<WordNote[]>([])
  const [looking, setLooking] = useState(false)
  const lang = tag(p.language)
  useEffect(() => {
    setOrigin(location.origin); setCanShare(!!navigator.share)
    if (!p.publicId) api<{ title: string }>(`/api/pages/${p.id}/publish`).then((r) => setTitle((now) => now ?? r.title)).catch(() => setTitle((now) => now ?? ''))
  }, [p.id, p.publicId])
  // Written while the page was being read. Publishing never waits for it, and an answer that comes late is left out.
  useEffect(() => {
    if (p.publicId) return
    let on = true, first = true
    const ask = async () => {
      const r = await api<{ picture: string | null; words: WordNote[]; looking: boolean }>(`/api/pages/${p.id}/notes`).catch(() => null)
      if (!on) return
      if (first && r?.picture) setPicture(r.picture)
      first = false
      if (r?.words.length) setWords(r.words)
      setLooking(!!r?.looking)
      if (r?.looking) setTimeout(ask, 3000)
    }
    void ask()
    return () => { on = false }
  }, [p.id, p.publicId])
  const link = `${origin}/listen/${done}`

  async function publish() {
    setBusy(true); setProblem('')
    try {
      const r = await api<{ publicId: string; voiceDeleted: boolean }>(`/api/pages/${p.id}/publish`, { json: { title, readerName: reader, picture, words, listed } })
      setDone(r.publicId); setGone(r.voiceDeleted); if (r.voiceDeleted) setVoice(false)
      scrollTo({ top: 0 })
    } catch (e) { setProblem(say(e)) } finally { setBusy(false) }
  }
  const patch = (json: object) => api(`/api/pages/${p.id}`, { method: 'PATCH', json })
  const list = (on: boolean) => { setListed(on); if (done) void patch({ action: 'list', listed: on }).catch((e) => { setListed(!on); setProblem(say(e)) }) }
  const library = <label className="choice"><input type="checkbox" checked={listed} onChange={(e) => list(e.target.checked)} /><span>{t('publish.list')}<br /><small className="hint">{t('publish.listHint')}</small></span></label>
  async function again(sentence: string) {
    try { await patch({ action: 'reopen' }); router.push(`/read/${p.id}#${sentence}`) } catch (e) { setProblem(say(e)) }
  }
  const turn = `${origin}/turn/${done}`
  async function forget() {
    try { await api('/api/voice', { method: 'DELETE' }); setVoice(false); setGone(true) } catch (e) { setProblem(say(e)) }
  }
  async function next() {
    if (!p.nextSample) return router.push(`/?after=${p.id}`)
    setBusy(true)
    try { const { pageId } = await api<{ pageId: string }>('/api/pages', { json: { sampleId: p.nextSample, previousId: p.id } }); router.push(`/read/${pageId}`) } catch (e) { setProblem(say(e)); setBusy(false) }
  }
  const facts = (
    <ul className="facts">
      <li><Check aria-hidden />{t('publish.ready', { n: p.sentences })}</li>
      {p.repaired > 0 && <li><AudioLines aria-hidden />{t('publish.repaired', { n: p.repaired })}</li>}
      <li><History aria-hidden />{p.recap ? t('publish.recap') : t('publish.norecap')}</li>
    </ul>
  )
  const note = (label: string, value: string, max: number, change: (v: string) => void, drop: () => void, source?: string | null) => (
    <div className="field">
      <label className="field"><span>{label}</span><textarea className="input" rows={2} maxLength={max} value={value} lang={lang} onChange={(e) => change(e.target.value)} /></label>
      <div className="foot">
        {source ? <a className="hint" href={source} target="_blank" rel="noreferrer">{t('book.source')}: {new URL(source).hostname}</a> : <span />}
        <button type="button" className="btn quiet danger" aria-label={`${t('notes.remove')}: ${label}`} onClick={drop}><X aria-hidden />{t('notes.remove')}</button>
      </div>
    </div>
  )
  if (!done) return (
    <main className="plainpage" id="main">
      <h1 className="big">{t('publish.title')}</h1>
      {facts}
      <form className="stack" id="publish" onSubmit={(e) => { e.preventDefault(); void publish() }}>
        <label className="field"><span>{t('publish.name')}</span>
          <input className="input" required maxLength={100} value={title ?? ''} disabled={title === null} onChange={(e) => setTitle(e.target.value)} lang={lang} style={{ font: '400 1.35rem/1.7 var(--book)' }} />
        </label>
        <label className="field"><span>{t('publish.reader')}</span><input className="input" maxLength={60} value={reader} autoComplete="name" onChange={(e) => setReader(e.target.value)} /><small>{t('publish.readerHint')}</small></label>
        {library}
        {(picture !== null || words.length > 0) && (
          <fieldset className="stack ainotes">
            <legend>{t('notes.title')}</legend>
            <p className="hint">{t('notes.review')}</p>
            {picture !== null && note(t('notes.picture'), picture, 400, setPicture, () => setPicture(null))}
            {words.map((w, i) => <div key={w.word}>{note(t('notes.meaning', { word: w.word }), w.meaning, 300, (meaning) => setWords(words.map((x, j) => (j === i ? { ...x, meaning } : x))), () => setWords(words.filter((_, j) => j !== i)), w.source)}</div>)}
          </fieldset>
        )}
        <p className="hint" role="status">{looking ? t('notes.looking') : ''}</p>
      </form>
      {voice && <div><p className="hint">{t('consent.deleted')}</p><button className="btn quiet" style={{ marginLeft: -12 }} onClick={() => void forget()}>{t('consent.delete')}</button></div>}
      <div className="dock">
        <p className={`say${problem ? ' problem' : ''}`} role="status">{problem || (gone ? t('consent.gone') : '')}</p>
        <button form="publish" className={`btn solid${busy ? ' busy' : ''}`} aria-busy={busy} disabled={busy || title === null}>{busy ? t('publish.working') : t('publish.button')}</button>
      </div>
    </main>
  )
  return (
    <main className="plainpage" id="main">
      <div className="stack">
        <h1 className="big">{t('publish.done')}</h1>
        <p>{t('publish.share')}</p>
        <input className="input" readOnly value={link} aria-label={t('publish.copy')} onFocus={(e) => e.target.select()} />
        <div className="foot" style={{ justifyContent: 'flex-start' }}>
          <Link className="btn solid" href={`/listen/${done}`}><Headphones aria-hidden />{t('publish.open')}</Link>
          {canShare && <button className="btn" onClick={() => void navigator.share({ title: 'Vachan', url: link }).catch(() => {})}><Share2 aria-hidden />{t('publish.send')}</button>}
          <button className="btn" onClick={() => void navigator.clipboard.writeText(link).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2500) })}>{copied ? <Check aria-hidden /> : <Copy aria-hidden />}<span role="status">{copied ? t('publish.copied') : t('publish.copy')}</span></button>
          <a className="btn" href={`/api/listen/${done}/epub`}><Download aria-hidden />{t('publish.epub')}</a>
        </div>
      </div>
      {facts}
      {gone && <p className="hint">{t('publish.voiceDeleted')}</p>}
      {problem && <p className="problem" role="alert">{problem}</p>}
      {p.asked !== null && <p>{p.asked ? t('publish.askedBy', { name: p.asked }) : t('publish.asked')}</p>}
      {marks.length > 0 && (
        <section className="stack" aria-labelledby="marks">
          <h2 id="marks">{t('ears.found')}</h2>
          <p className="hint">{t('ears.foundHint')}</p>
          {marks.map((m) => (
            <article key={m.sentence} className="stack" style={{ gap: 8, borderTop: '1px solid var(--line)', paddingTop: 16 }}>
              <p className="book" lang={lang} style={{ color: 'var(--ink)', fontSize: '1.3rem' }}>{m.text}</p>
              <span className="foot" style={{ justifyContent: 'flex-start' }}><PlayButton sound={sound} src={`/api/pages/${p.id}/sentences/${m.id}/audio`}>{t('desk.play')}</PlayButton>
                <button className="btn" onClick={() => void again(m.id)}>{t('mark.again')}</button>
                <button className="btn quiet" onClick={() => void patch({ action: 'settle', sentence: m.sentence }).then(() => setMarks((all) => all.filter((x) => x !== m)), (e) => setProblem(say(e)))}>{t('ears.fine')}</button></span>
            </article>
          ))}
        </section>
      )}
      <section className="stack" aria-labelledby="turn">
        <h2 id="turn">{t('turn.share')}</h2>
        <p className="hint">{t('turn.shareHint')}</p>
        {p.turns.length > 0 && <ul className="facts">{p.turns.map((n, i) => <li key={i}><Check aria-hidden />{n ? t('turn.both', { name: n }) : t('turn.bothFriend')}</li>)}</ul>}
        <div className="foot" style={{ justifyContent: 'flex-start' }}>
          <a className="btn" href={`https://wa.me/?text=${encodeURIComponent(`${t('turn.text')} ${turn}`)}`} target="_blank" rel="noreferrer"><MessageCircle aria-hidden />{t('club.whatsapp')}</a>
          <button className="btn" onClick={() => void navigator.clipboard.writeText(turn).then(() => { setSent(true); setTimeout(() => setSent(false), 2500) })}>{sent ? <Check aria-hidden /> : <Copy aria-hidden />}<span role="status">{t(sent ? 'publish.copied' : 'turn.copy')}</span></button>
        </div>
      </section>
      {library}
      <Card lines={p.lines} language={p.language} book={p.book} author={p.author} />
      <section className="stack" aria-labelledby="notes">
        <h2 id="notes">{t('publish.notes')}</h2>
        {notes.length === 0 && <p className="hint">{t('publish.noNotes')}</p>}
        {notes.map((n) => (
          <article key={n.id} className="stack" style={{ gap: 8, borderTop: '1px solid var(--line)', paddingTop: 16 }}>
            <p className="book" lang={n.translated ? lang : tag(n.language)} style={{ color: 'var(--ink)', fontSize: '1.3rem' }}>{n.translated ?? n.text}</p>
            {n.translated && <p className="hint" lang={tag(n.language)}>{n.text}</p>}
            <span className="foot" style={{ justifyContent: 'flex-start' }}><PlayButton sound={sound} src={`/api/notes/${n.id}`}>{t('desk.play')}</PlayButton><button className="btn quiet danger" onClick={() => void api(`/api/notes/${n.id}`, { method: 'DELETE' }).then(() => setNotes((all) => all.filter((x) => x.id !== n.id)), (e) => setProblem(say(e)))}>{t('publish.noteDelete')}</button></span>
          </article>
        ))}
      </section>
      <p><Link href="/requests">{t('publish.wanted')}</Link></p>
      <div className="dock"><button className={`btn solid${busy ? ' busy' : ''}`} disabled={busy} onClick={() => void next()}>{t('home.next')}</button></div>
    </main>
  )
}
