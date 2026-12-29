'use client'
import { BookOpen, CalendarCheck, Drama, Gift, Headphones, History, Play, Plus, ScanText, Trash2 } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { LANGUAGES, type Lang, tag } from '@/lib/languages'
import type { Key } from '@/lib/i18n-client'
import { REST, type Habit } from '@/lib/streak'
import { displayWords, splitSentences } from '@/lib/text'
import { AddPage } from './AddPage'
import { PlayButton } from './Cards'
import { api, useSay, useSound, useT } from './client'
import { PlanCard, type PlanView } from './Plan'

type Sample = { id: string; lang: string; title: string; author: string; text: string; sourceUrl: string; hook: { lang: string; text: string } | null }
export type Shelf = { id: string; status: string; language: Lang; book_title: string; sample_id: string | null; public_id: string | null; title: string | null; first: string | null; notes: number; thanks: string | null; marks: number; asked: string | null; due: boolean }

export function Home({ samples, scans, scenes, shelf, previousId, sampleBook, startIn, habit, plan, clubs, given, ready }: { samples: Sample[]; scans: { id: string; lang: string }[]; scenes: { id: string; lang: string; name: string }[]; shelf: Shelf[]; previousId: string | null; sampleBook: string; startIn: string; habit: Habit; plan: PlanView; given: { pages: number; minutes: number; heard: number }; ready: { id: string; title: string }[]; clubs: { id: string; name: string; title: string; language: Lang; done: number; total: number }[] }) {
  const t = useT(), say = useSay(), router = useRouter()
  const [lang, setLang] = useState(startIn)
  const [picked, setPicked] = useState(startIn) // shown as chosen at once; the page follows when its typeface is ready
  const latest = useRef(startIn)
  const [busy, setBusy] = useState<string | null>(null)
  const [problem, setProblem] = useState('')
  const [adding, setAdding] = useState(false)
  const book = useRef<HTMLDivElement>(null)
  const sample = samples.find((s) => s.lang === lang) ?? samples[0]
  const scan = scans.find((s) => s.lang === lang), scene = scenes.find((s) => s.lang === lang)
  useEffect(() => { if (previousId) setAdding(true) }, [previousId])

  async function open(what: 'sample' | 'scan' | 'part') {
    setBusy(what); setProblem('')
    try {
      const { pageId } = await api<{ pageId: string }>('/api/pages', { json: what === 'sample' ? { sampleId: sample.id } : what === 'part' ? { sampleId: scene!.id } : { scanId: scan!.id } })
      router.push(`/read/${pageId}`)
    } catch (e) { setProblem(say(e)); setBusy(null) }
  }
  async function choose(next: string) {
    setPicked(next); latest.current = next
    // Wait for the script's typeface, so the page does not change shape after it appears.
    const text = samples.find((s) => s.lang === next)?.text.slice(0, 80) ?? ''
    const family = getComputedStyle(book.current!).fontFamily
    await Promise.race([document.fonts.load(`28px ${family}`, text), new Promise((r) => setTimeout(r, 1500))]).catch(() => {})
    if (latest.current === next) setLang(next)
  }

  const again = shelf.find((p) => p.due)
  let n = 0
  const sentences = splitSentences(sample.text)
  return (
    <main className="home" id="main">
      <section className="opening">
        <h1>{t('home.hook')}</h1>
        <p className="lead">{t('home.lead')} {t('home.remember')}</p>
        <Link className="btn first" href="/example"><Play aria-hidden />{t('home.example')}</Link>
        {again && <Link className="btn first" href={`/read/${again.id}/recall`}><History aria-hidden /><span>{t('home.due')} <b lang={tag(again.language)}>{named(again)}</b></span></Link>}
        {ready.map((r) => <Link key={r.id} className="btn first" href={`/listen/${r.id}`}><Headphones aria-hidden /><span>{t('wish.ready')} <b>{r.title}</b></span></Link>)}
        <p>{t('home.club')} <Link href="/club/new">{t('home.clubStart')}</Link></p>
        <p><Link href="/cowork">{t('home.cowork')}</Link></p>
        <fieldset>
          <legend className="hint" style={{ marginBottom: 4 }}>{t('home.choose')}</legend>
          <div className="langs">
            {Object.entries(LANGUAGES).map(([code, l]) => (
              <label key={code}>
                <input type="radio" name="lang" value={code} checked={picked === code} onChange={() => void choose(code)} />
                <span lang={tag(code)}>{l.name}<span className="sr"> {l.english}</span></span>
              </label>
            ))}
          </div>
        </fieldset>
      </section>

      <section className="leaf" aria-label={sample.title}>
        <div className="inner">
          <p className="credit">
            <span lang={tag(lang)}><b>{sample.title}</b>, {sample.author}</span>
            <a href={sample.sourceUrl} target="_blank" rel="noreferrer">{t('home.source')}</a>
          </p>
          {sample.hook && <p className="hook" lang={sample.hook.lang}>{sample.hook.text}</p>}
          {/* The first sentence takes ink once, to show what reading does. */}
          <div className="book" lang={tag(lang)} ref={book} key={sample.id}>
            <p>{sentences.map((s, i) => <span key={i}>{displayWords(s).map((w, k) => {
              const at = i === 0 ? n++ : -1
              return <span key={k}><span className={at >= 0 ? 'w inking' : 'w'} style={at >= 0 ? { ['--at' as string]: `${500 + at * 210}ms`, ['--d' as string]: '200ms' } : undefined}>{w}</span> </span>
            })}</span>)}</p>
          </div>
          <div className="more">
            <button className="btn quiet" onClick={() => setAdding(true)}><Plus aria-hidden />{t('home.own')}</button>
            {scene && <button className={`btn quiet${busy === 'part' ? ' busy' : ''}`} aria-busy={busy === 'part'} disabled={!!busy} onClick={() => open('part')}><Drama aria-hidden />{t('home.part', { name: scene.name })}</button>}
            {scan && <button className={`btn quiet${busy === 'scan' ? ' busy' : ''}`} aria-busy={busy === 'scan'} disabled={!!busy} onClick={() => open('scan')}><ScanText aria-hidden />{t('home.scan')}</button>}
            <Link className="btn quiet aside" href={`/listen/${sampleBook}`}><Headphones aria-hidden />{t('home.hear')}</Link>
          </div>
        </div>
      </section>

      {clubs.length > 0 && (
        <section className="shelf" aria-labelledby="clubs">
          <h2 id="clubs">{t('home.clubs')}</h2>
          <ul>{clubs.map((c) => <li key={c.id}><div><b>{c.name}</b><span className="hint"><span lang={tag(c.language)}>{c.title}</span>, {c.done}/{c.total}</span></div><Link className="btn" href={`/club/${c.id}`} aria-label={`${t('home.listen')}: ${c.name}`}>{t('home.listen')}</Link></li>)}</ul>
        </section>
      )}
      {shelf.length > 0 && <Shelves shelf={shelf} habit={habit} plan={plan} given={given} />}
      <nav className="ways" aria-label={t('home.more')}><Link href="/me">{t('me.title')}</Link><Link href="/fortnight">{t('fort.title')}</Link><Link href="/requests">{t('home.requests')}</Link><Link href="/library">{t('home.library')}</Link><Link href="/accuracy">{t('app.accuracy')}</Link></nav>

      <div className="dock">
        <p className={`say${problem ? ' problem' : ''}`} role="status">{problem}</p>
        <div className="row">
          <Link className="btn aside" href={`/listen/${sampleBook}`} style={{ minHeight: 60 }}><Headphones aria-hidden />{t('home.hear')}</Link>
          <button className={`btn solid${busy === 'sample' ? ' busy' : ''}`} aria-busy={busy === 'sample'} disabled={!!busy} onClick={() => open('sample')}>
            <BookOpen aria-hidden />{busy === 'sample' ? t('home.opening') : t('home.read')}
          </button>
        </div>
      </div>
      {adding && <AddPage language={lang as Lang} previousId={previousId} onClose={() => { setAdding(false); if (previousId) router.replace('/') }} />}
    </main>
  )
}

const named = (p: Shelf) => p.title || p.book_title || p.first?.slice(0, 60) || LANGUAGES[p.language].name

function Shelves({ shelf, habit, plan, given }: { shelf: Shelf[]; habit: Habit; plan: PlanView; given: { pages: number; minutes: number; heard: number } }) {
  const t = useT(), say = useSay(), router = useRouter(), sound = useSound()
  const [asking, setAsking] = useState<string | null>(null)
  const [problem, setProblem] = useState('')
  async function remove(id: string) {
    try { await api(`/api/pages/${id}`, { method: 'DELETE' }); setAsking(null); router.refresh() } catch (e) { setProblem(say(e)) }
  }
  return (
    <section className="shelf" aria-labelledby="shelf">
      <h2 id="shelf">{t('app.pages')}</h2>
      <PlanCard {...plan} />
      {habit.total > 0 && <p className="habit"><CalendarCheck aria-hidden /><span>{habit.row > 0 && <b>{t('home.streak', { n: habit.row })} </b>}{t('home.total', { n: habit.total })} {habit.rested > 0 && `${t('home.rested', { n: habit.rested, of: REST })} `}{!habit.today && t('home.one')}</span></p>}
      {given.pages > 0 && <p className="habit"><Gift aria-hidden />{t('home.given', { n: given.pages, m: given.minutes, h: given.heard })}</p>}
      {problem && <p className="problem" role="alert">{problem}</p>}
      <ul>
        {shelf.map((p) => (
          <li key={p.id}>
            <div>
              <b lang={tag(p.language)}>{named(p)}</b>
              <span className="hint">{t(`home.status.${p.status}` as Key)}{p.notes > 0 && `, ${t('publish.notes')}: ${p.notes}`}{p.marks > 0 && `, ${t('ears.shelf', { n: p.marks })}`}</span>
              {p.asked !== null && <span className="hint" style={{ display: 'block' }}>{p.asked ? t('publish.askedBy', { name: p.asked }) : t('publish.asked')}</span>}
            </div>
            {asking === p.id ? (
              <div className="stack" style={{ gap: 8 }}>
                <p>{t('home.deleteAsk')}</p>
                <span className="foot">
                  <button className="btn" autoFocus onClick={() => setAsking(null)}>{t('app.cancel')}</button>
                  <button className="btn danger" onClick={() => remove(p.id)}>{t('home.delete')}</button>
                </span>
              </div>
            ) : (
              <>
                {p.thanks && <PlayButton sound={sound} src={`/api/notes/${p.thanks}`}>{t('home.thanks')}</PlayButton>}
                <Link className="btn" href={p.status === 'published' ? `/read/${p.id}/publish` : `/read/${p.id}`}>{p.status === 'published' ? t('home.listen') : t('home.continue')}</Link>
                <button className="btn quiet" aria-label={`${t('home.delete')}: ${p.title || p.book_title}`} onClick={() => setAsking(p.id)}><Trash2 aria-hidden /></button>
              </>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
