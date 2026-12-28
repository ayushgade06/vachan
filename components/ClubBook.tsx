'use client'
import Link from 'next/link'
import { useRef, useState, type ComponentProps } from 'react'
import { tag, type Lang } from '@/lib/languages'
import { api, useT } from './client'
import { Player } from './Player'

type Page = Omit<ComponentProps<typeof Player>, 'ui' | 'talk'>
type Slot = { id: string; n: number; first: string; page: Page | null }

/** The club's book: every finished page in order, moving on by itself. A page nobody has read yet is named, not skipped in silence. */
export function ClubBook({ club, slots, from, ui, talk, member }: { club: { id: string; name: string; title: string; language: Lang; example: boolean }; slots: Slot[]; from: number; ui: string; talk: boolean; member: boolean }) {
  const t = useT(), lang = tag(club.language)
  const first = slots.findIndex((s) => s.page && s.n >= from)
  const [at, setAt] = useState(first >= 0 ? first : slots.findIndex((s) => s.page))
  const [auto, setAuto] = useState(false), [told, setTold] = useState('')
  const notice = useRef<HTMLAudioElement>(null), begun = useRef(-1)
  const tell = (what: 'start' | 'heard') => { if (member) void api(`/api/club-pages/${slots[at].id}`, { json: { action: what } }).catch(() => {}) }
  const go = (i: number, play: boolean) => { notice.current?.pause(); setAuto(play); setAt(i); setTold('') }

  function next() {
    tell('heard')
    const to = slots.findIndex((s, i) => i > at && s.page)
    const missing = slots.slice(at + 1, to < 0 ? undefined : to).filter((s) => !s.page)
    const after = () => (to < 0 ? setTold([...missing.map((s) => t('club.unread', { n: s.n })), t('club.bookEnd')].join(' ')) : go(to, true))
    if (!missing.length) return after()
    setTold(missing.map((s) => t('club.unread', { n: s.n })).join(' '))
    const a = notice.current!
    a.currentTime = 0; a.onended = after
    a.play().catch(after) // the words on screen say the same
  }
  const page = slots[at].page!
  return (
    <>
      <Player {...page} ui={ui} talk={talk} auto={auto} onEnd={next}
        onStart={() => { if (begun.current !== at) { begun.current = at; tell('start') } }}
        above={<div className="stack" style={{ gap: 8 }}>
          <p><Link href={`/club/${club.id}`}>{club.name}</Link></p>
          {club.example && <p className="by">{t('club.example')}</p>}
          <p className="by">{t('club.page', { n: slots[at].n })}, <span lang={lang}>{club.title}</span></p>
        </div>}
        below={<section className="stack" aria-labelledby="book">
          <h2 id="book">{t('club.whole')}</h2>
          <p role="status">{told}</p>
          <ol className="contents">{slots.map((s, i) => (
            <li key={s.id}>{s.page
              ? <button className="btn" aria-current={i === at || undefined} onClick={() => go(i, true)}><span>{t('club.page', { n: s.n })}</span> <span lang={lang}>{s.page.title}</span></button>
              : <p className="by">{t('club.unread', { n: s.n })}</p>}</li>
          ))}</ol>
        </section>} />
      <audio ref={notice} preload="none" src={`/help/unread-${ui}.mp3`} />
    </>
  )
}
