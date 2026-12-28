'use client'
import { BookOpen, Check, Copy, Headphones, MessageCircle, MessagesSquare, Mic, UserMinus } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import type { ClubView } from '@/lib/clubs'
import type { Key } from '@/lib/i18n-client'
import { tag } from '@/lib/languages'
import { AddPage } from './AddPage'
import { api, useSay, useT } from './client'
import { MyName } from './NewClub'
import { Meet, Next } from './Next'
import { Thread } from './Thread'

export function Club({ initial, invite, name }: { initial: ClubView; invite: string | null; name: string }) {
  const t = useT(), say = useSay(), router = useRouter()
  const [club, setClub] = useState(initial)
  const [busy, setBusy] = useState(''), [problem, setProblem] = useState(''), [copied, setCopied] = useState(false)
  const [origin, setOrigin] = useState(''), [talking, setTalking] = useState<string | null>(null)
  const [adding, setAdding] = useState<string | null>(null), [asking, setAsking] = useState<'leave' | 'end' | null>(null)
  useEffect(() => setOrigin(location.origin), [])
  const lang = tag(club.language), listen = `/club/${club.id}/listen`, link = `${origin}/club/${club.id}?join=${club.invite}`

  async function act(what: string, json: object) {
    setBusy(what); setProblem('')
    try { setClub(await api<ClubView>(`/api/clubs/${club.id}`, { json })); setAsking(null); return true } catch (e) { setProblem(say(e)); return false } finally { setBusy('') }
  }
  /** A sample page opens at once. For your own book, the photo or text is asked for first. */
  async function read(p: ClubView['pages'][number]) {
    if (p.pageId) return router.push(`/read/${p.pageId}`)
    if (!p.sampleId) return setAdding(p.id)
    setBusy(p.id); setProblem('')
    try { const { pageId } = await api<{ pageId: string }>('/api/pages', { json: { clubPage: p.id } }); router.push(`/read/${pageId}`) } catch (e) { setProblem(say(e)); setBusy('') }
  }
  const copy = () => void navigator.clipboard.writeText(link).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2500) })
  const active = club.members.filter((m) => m.week && m.name)
  return (
    <main className="plainpage" id="main">
      <div className="stack" style={{ gap: 8 }}>
        <h1 className="big">{club.name}</h1>
        <p><span lang={lang} className="booktitle">{club.title}</span>{club.author && <span lang={lang}>, {club.author}</span>}</p>
        {club.example && <p className="label">{t('club.example')}</p>}
        {club.classroom && <p className="label">{t('class.label')}</p>}
        {club.ended && <p className="label">{t('club.ended')}</p>}
        {club.classroom && <p className="hint">{t(club.host ? 'class.hint' : 'class.pupil')}</p>}
        {(!club.classroom || club.member) && <p>{t('club.progress', { n: club.finished, total: club.pages.length, m: club.minutes })}</p>}
        {club.points !== null && <p><Link href="/fortnight">{t('fort.title')}</Link>. {t('fort.points', { n: club.points })}</p>}
        {active.length > 0 && <p className="hint">{t('club.week', { names: active.map((m) => m.name).join(', ') })}</p>}
        {club.finished > 0 && !club.classroom && <Link className="btn solid" style={{ justifySelf: 'start' }} href={listen}><Headphones aria-hidden />{t('club.listen')}</Link>}
      </div>
      <p className={problem ? 'problem' : 'sr'} role="status">{problem}</p>

      {!club.member && !club.example && !club.ended && (invite && !club.removed ? (
        <form className="panel stack" onSubmit={(e) => { e.preventDefault(); void act('join', { action: 'join', invite, ...Object.fromEntries(new FormData(e.currentTarget)) }).then((ok) => { if (ok) history.replaceState(null, '', `/club/${club.id}`) }) }}>
          <h2>{t('club.joinTitle')}</h2>
          <p>{t('club.joinLead', { n: club.count })}</p>
          {club.classroom && <p>{t('class.rule')}</p>}
          <MyName name={name} />
          <button className={`btn solid${busy === 'join' ? ' busy' : ''}`} disabled={!!busy} style={{ justifySelf: 'start' }}>{t('club.join')}</button>
        </form>
      ) : <p>{t(club.removed ? 'club.removed' : 'club.needInvite')}</p>)}

      {club.pages.length > 0 && <section className="shelf inpage" aria-labelledby="pages">
        <h2 id="pages">{t('club.pages')}</h2>
        {club.member && !club.ended && <p className="hint">{t('club.claimHint')}</p>}
        <ul>
          {club.pages.map((p) => (
            <li key={p.id}>
              <div>
                <span className="hint">{t('club.page', { n: p.n })}</span>
                {p.first && <b lang={lang}>{p.first}</b>}
                <span className="hint">{p.synthetic ? t('club.computer') : p.by ? t(`club.by.${p.state}` as Key, { name: p.by }) : t(`club.state.${p.state}` as Key)}</span>
              </div>
              {club.member && !club.ended && p.state === 'free' && <button className={`btn${busy === p.id ? ' busy' : ''}`} disabled={!!busy} aria-label={`${t('club.claim')}: ${t('club.page', { n: p.n })}`} onClick={() => void act(p.id, { action: 'claim', page: p.id })}>{t('club.claim')}</button>}
              {club.member && !club.ended && p.mine && p.state !== 'finished' && <button className={`btn solid${busy === p.id ? ' busy' : ''}`} disabled={!!busy} aria-label={`${t(p.pageId ? 'home.continue' : 'club.read')}: ${t('club.page', { n: p.n })}`} onClick={() => void read(p)}><Mic aria-hidden />{t(p.pageId ? 'home.continue' : 'club.read')}</button>}
              {club.member && !club.ended && (p.mine || club.host) && (p.state === 'claimed' || p.state === 'reading') && <button className="btn quiet" disabled={!!busy} aria-label={`${t('club.release')}: ${t('club.page', { n: p.n })}`} onClick={() => void act('release', { action: 'release', page: p.id })}>{t('club.release')}</button>}
              {club.host && !club.ended && p.state === 'finished' && !p.mine && <button className="btn quiet danger" disabled={!!busy} aria-label={`${t('club.takeOut')}: ${t('club.page', { n: p.n })}`} onClick={() => void act('release', { action: 'release', page: p.id })}>{t('club.takeOut')}</button>}
              {p.state === 'finished' && (p.mine || !club.classroom) && <Link className="btn" aria-label={`${t('home.listen')}: ${t('club.page', { n: p.n })}`} href={p.mine && p.pageId ? `/read/${p.pageId}/publish` : `${listen}?from=${p.n}`}>{p.mine ? <BookOpen aria-hidden /> : <Headphones aria-hidden />}{t('home.listen')}</Link>}
              {club.member && !club.classroom && p.state === 'finished' && <button className="btn quiet" aria-expanded={talking === p.id} aria-label={`${t('talk.title')}: ${t('club.page', { n: p.n })}`} onClick={() => setTalking(talking === p.id ? null : p.id)}><MessagesSquare aria-hidden />{t('talk.title')}{p.talk > 0 && ` (${p.talk})`}</button>}
              {talking === p.id && <Thread page={p.id} hear={`${listen}?from=${p.n}`} name={name} />}
            </li>
          ))}
        </ul>
      </section>}

      {club.next && club.count > 1 && club.next.choices.length > 1 && <Next club={club} busy={busy} act={act} />}
      {club.member && !club.ended && !club.classroom && <Meet club={club} busy={busy} act={act} />}

      {club.member && <>
        {club.invite && club.classroom && club.host && <section className="stack" aria-labelledby="code" style={{ gap: 8 }}><h2 id="code">{t('class.code')}</h2><p className="code">{club.invite}</p><p>{t('class.share', { link: `${origin.replace(/^https?:\/\//, '')}/class` })}</p><p className="hint">{t('class.rule')}</p></section>}
        {club.invite && !club.classroom && (
          <section className="stack" aria-labelledby="invite">
            <h2 id="invite">{t('club.invite')}</h2>
            <p className="hint">{t('club.inviteHint')}</p>
            <input className="input" readOnly value={link} aria-label={t('club.inviteLink')} onFocus={(e) => e.target.select()} />
            <div className="foot" style={{ justifyContent: 'flex-start' }}>
              <a className="btn" href={`https://wa.me/?text=${encodeURIComponent(`${t('club.inviteText', { book: club.title })} ${link}`)}`} target="_blank" rel="noreferrer"><MessageCircle aria-hidden />{t('club.whatsapp')}</a>
              <button className="btn" onClick={copy}>{copied ? <Check aria-hidden /> : <Copy aria-hidden />}<span role="status">{t(copied ? 'publish.copied' : 'publish.copy')}</span></button>
            </div>
          </section>
        )}
        <section className="shelf inpage" aria-labelledby="members">
          <h2 id="members">{t('club.members')}</h2>
          <ul>{club.members.map((m) => (
            <li key={m.id}><div><span>{m.name || '…'}</span> <span className="hint">{[m.host && t('club.host'), m.me && t('club.you')].filter(Boolean).join(', ')}</span></div>
              {club.host && !m.me && !club.ended && <button className="btn quiet danger" disabled={!!busy} aria-label={`${t('club.remove')}: ${m.name}`} onClick={() => void act('remove', { action: 'remove', member: m.id })}><UserMinus aria-hidden />{t('club.remove')}</button>}</li>
          ))}</ul>
        </section>
        {club.host && !club.classroom && <label className="choice"><input type="checkbox" checked={club.contest} disabled={!!busy} onChange={(e) => void act('contest', { action: 'contest', contest: e.target.checked })} /><span>{t('club.contest')}<br /><small className="hint">{t('club.contestHint')}</small></span></label>}
        {club.host && !club.classroom && <label className="choice"><input type="checkbox" checked={club.listed} disabled={!!busy} onChange={(e) => void act('list', { action: 'list', listed: e.target.checked })} /><span>{t('club.list')}<br /><small className="hint">{t('club.listHint')}</small></span></label>}
        {club.host && !club.ended && (
          <form className="stack" onSubmit={(e) => { e.preventDefault(); void act('rename', { action: 'rename', ...Object.fromEntries(new FormData(e.currentTarget)) }) }}>
            <label className="field"><span>{t('club.name')}</span><input className="input" name="name" defaultValue={club.name} required minLength={2} maxLength={60} /></label>
            <button className="btn" style={{ justifySelf: 'start' }} disabled={!!busy}>{t('club.saveName')}</button>
          </form>
        )}
        {asking ? (
          <div className="stack" style={{ gap: 8 }}>
            <p>{t(asking === 'end' ? 'club.endAsk' : 'club.leaveAsk')}</p>
            <span className="foot" style={{ justifyContent: 'flex-start' }}><button className="btn" autoFocus onClick={() => setAsking(null)}>{t('app.cancel')}</button><button className="btn danger" disabled={!!busy} onClick={() => void act(asking, { action: asking }).then((ok) => { if (ok && asking === 'leave') router.push('/') })}>{t(asking === 'end' ? 'club.end' : 'club.leave')}</button></span>
          </div>
        ) : (
          <span className="foot" style={{ justifyContent: 'flex-start' }}><button className="btn quiet" onClick={() => setAsking('leave')}>{t('club.leave')}</button>{club.host && !club.ended && <button className="btn quiet danger" onClick={() => setAsking('end')}>{t('club.end')}</button>}</span>
        )}
      </>}
      {club.example && <Link className="btn" style={{ justifySelf: 'start' }} href="/club/new">{t('club.start')}</Link>}
      {adding && <AddPage language={club.language} previousId={null} to={{ clubPage: adding, title: club.title, author: club.author }} onClose={() => setAdding(null)} />}
    </main>
  )
}
