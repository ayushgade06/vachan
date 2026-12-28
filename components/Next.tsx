'use client'
import { CalendarPlus, Vote } from 'lucide-react'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { calendar } from '@/lib/calendar'
import type { ClubView } from '@/lib/clubs'
import { tag } from '@/lib/languages'
import { useT } from './client'
import { download } from './download'

type Act = (what: string, json: object) => Promise<boolean>

/** Members vote on the next page. The advice comes from the reader's own last page, and only they see it. */
export function Next({ club, busy, act }: { club: ClubView; busy: string; act: Act }) {
  const t = useT(), { choices, tip } = club.next!, lang = tag(club.language)
  return (
    <section className="shelf inpage" aria-labelledby="next">
      <h2 id="next">{t('next.title')}</h2>
      <p>{tip ? t(`next.tip.${tip.tip}`, { n: tip.n }) : t('next.lead')}</p>
      <ul>{choices.map((c) => (
        <li key={c.id}>
          <div>
            <span className="hint">{[c.n && t('club.page', { n: c.n }), c.minutes ? t('next.minutes', { n: c.minutes }) : t('next.unknown')].filter(Boolean).join(', ')}</span>
            {c.title && <b lang={lang}>{c.title}</b>}
            <span className="hint">{t(`next.why.${c.why}`)}{c.why === 'asked' && <> <Link href="/requests">{t('next.open')}</Link></>}</span>
          </div>
          {c.votes > 0 && <span>{t('next.votes', { n: c.votes })}</span>}
          <button className="btn" aria-pressed={c.mine} disabled={!!busy || c.mine} aria-label={`${t(c.mine ? 'next.mine' : 'next.vote')}: ${c.n ? t('club.page', { n: c.n }) : c.title}`} onClick={() => void act('vote', { action: 'vote', choice: c.id })}><Vote aria-hidden />{t(c.mine ? 'next.mine' : 'next.vote')}</button>
        </li>
      ))}</ul>
    </section>
  )
}

/** The evening a club meets, with something to talk about. */
export function Meet({ club, busy, act }: { club: ClubView; busy: string; act: Act }) {
  const t = useT(), [when, setWhen] = useState('')
  // Written out in the browser, because a server and a browser can format the same day differently.
  useEffect(() => setWhen(club.meets ? new Date(club.meets).toLocaleString(`${document.documentElement.lang}-IN`, { timeZone: 'Asia/Kolkata', dateStyle: 'full', timeStyle: 'short' }) : ''), [club.meets])
  if (!club.meets && !club.host) return null
  return (
    <section className="stack" aria-labelledby="meet">
      <h2 id="meet">{t('meet.title')}</h2>
      {club.meets && <>
        <p><b>{when}</b></p>
        <p className="hint">{t('meet.note')}</p>
        <h3>{t('meet.questions')}</h3>
        {club.questions.length ? <ul className="asks">{club.questions.map((q, i) => (
          <li key={i}><span className="hint">{t('club.page', { n: q.n })}</span><br />{q.question ? <span lang={tag(club.language)}>{q.question}</span> : <>{t('meet.what')} <q lang={tag(club.language)}>{q.quote}</q></>}</li>
        ))}</ul> : <p>{t('meet.none')}</p>}
        <button className="btn" style={{ justifySelf: 'start' }} onClick={() => download(calendar([new Date(club.meets!)], `${club.name}: ${club.title}`, `${location.origin}/club/${club.id}`), 'vachan-club.ics')}><CalendarPlus aria-hidden />{t('meet.calendar')}</button>
      </>}
      {club.host && (
        <form className="foot" style={{ justifyContent: 'flex-start', alignItems: 'end' }} onSubmit={(e) => { e.preventDefault(); void act('meet', { action: 'meet', ...Object.fromEntries(new FormData(e.currentTarget)) }) }}>
          <label className="field"><span>{t('meet.set')}</span><input className="input" type="datetime-local" name="at" required /></label>
          <button className="btn" disabled={!!busy}>{t('meet.save')}</button>
          {club.meets && <button type="button" className="btn quiet" disabled={!!busy} onClick={() => void act('meet', { action: 'meet' })}>{t('meet.clear')}</button>}
        </form>
      )}
    </section>
  )
}
