'use client'
import { Headphones, Mic, Send, Square } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useRef, useState } from 'react'
import type { Key } from '@/lib/i18n-client'
import { LANGUAGES, tag, type Lang } from '@/lib/languages'
import type { Asked, Wish } from '@/lib/requests'
import { AddPage } from './AddPage'
import { api, useSay, useT } from './client'
import { MyName } from './NewClub'
import { Report } from './Report'
import { useMic, wavFile } from './useMic'

export function Requests({ initial, language, name, clubs }: { initial: Asked[]; language: Lang; name: string; clubs: { id: string; name: string }[] }) {
  const t = useT(), say = useSay(), router = useRouter(), mic = useMic()
  const [list, setList] = useState(initial), [busy, setBusy] = useState(''), [problem, setProblem] = useState(''), [told, setTold] = useState('')
  const [w, setW] = useState<Wish>({ title: '', author: '', language, detail: '' })
  const [taking, setTaking] = useState<string | null>(null), [adding, setAdding] = useState<Asked | null>(null)
  const titleBox = useRef<HTMLInputElement>(null)

  async function run(what: string, call: () => Promise<Asked[]>) {
    setBusy(what); setProblem(''); setTold('')
    try { setList(await call()); return true } catch (e) { setProblem(say(e)); return false } finally { setBusy('') }
  }
  const act = (id: string, json: object) => run(id, () => api<Asked[]>(`/api/requests/${id}`, { json }))
  async function speak() {
    setProblem(''); setTold('')
    try {
      await mic.start({ cut: 'whole', limit: 20, onCut: async (pcm) => {
        setBusy('hear')
        const form = new FormData(); form.set('audio', wavFile(pcm)); form.set('language', w.language)
        try { const r = await api<Wish>('/api/requests/hear', { method: 'POST', body: form }); setW({ title: r.title, author: r.author, language: r.language, detail: r.detail }); setTold(t('wish.check')); titleBox.current?.focus() } catch (e) { setProblem(say(e)) } finally { setBusy('') }
      } })
    } catch (e) { setProblem(say(e)) }
  }
  const mine = list.filter((r) => r.mine), others = list.filter((r) => !r.mine)
  const about = (r: Asked) => <div><b lang={tag(r.language)}>{r.title}</b><span className="hint">{[r.author, LANGUAGES[r.language].name].filter(Boolean).join(', ')}</span>{r.detail && <span className="hint">{r.detail}</span>}<span className="hint">{r.club && r.state !== 'finished' ? t('wish.club', { name: r.club }) : t(`wish.state.${r.state}` as Key)}</span></div>
  return (
    <>
      <p className={problem ? 'problem' : 'hint'} role="status">{problem || told}</p>
      {mine.length > 0 && (
        <section className="shelf inpage" aria-labelledby="mine"><h2 id="mine">{t('wish.mine')}</h2><ul>{mine.map((r) => (
          <li key={r.id}>{about(r)}
            {r.publicId ? <Link className="btn solid" href={`/listen/${r.publicId}`}><Headphones aria-hidden />{t('wish.listen')}</Link>
              : <>{(r.state === 'claimed' || r.state === 'reading') && <button className="btn quiet" disabled={!!busy} aria-label={`${t('wish.again')}: ${r.title}`} onClick={() => void act(r.id, { action: 'release' })}>{t('wish.again')}</button>}<button className="btn quiet danger" disabled={!!busy} aria-label={`${t('wish.remove')}: ${r.title}`} onClick={() => void act(r.id, { action: 'remove' })}>{t('wish.remove')}</button></>}
          </li>))}</ul></section>
      )}
      <section className="shelf inpage" aria-labelledby="open">
        <h2 id="open">{t('wish.open')}</h2>
        {others.length === 0 && <p>{t('wish.none')}</p>}
        <ul>{others.map((r) => (
          <li key={r.id}>{about(r)}
            {r.state === 'free' && taking !== r.id && <button className="btn" disabled={!!busy} aria-label={`${t('club.claim')}: ${r.title}`} onClick={() => (name && !clubs.length ? void act(r.id, { action: 'claim' }) : setTaking(r.id))}>{t('club.claim')}</button>}
            {r.byMe && r.state !== 'finished' && <>
              <button className="btn solid" disabled={!!busy} aria-label={`${t(r.pageId ? 'home.continue' : 'club.read')}: ${r.title}`} onClick={() => (r.pageId ? router.push(`/read/${r.pageId}`) : setAdding(r))}><Mic aria-hidden />{t(r.pageId ? 'home.continue' : 'club.read')}</button>
              <button className="btn quiet" disabled={!!busy} aria-label={`${t('club.release')}: ${r.title}`} onClick={() => void act(r.id, { action: 'release' })}>{t('club.release')}</button></>}
            {r.byMe && r.publicId && <Link className="btn" href={`/listen/${r.publicId}`}>{t('home.listen')}</Link>}
            {!r.byMe && <Report kind="request" target={r.id} name={r.title} />}
            {taking === r.id && r.state === 'free' && (
              <form className="stack" style={{ flex: '1 1 100%' }} onSubmit={(e) => { e.preventDefault(); void act(r.id, { action: 'claim', ...Object.fromEntries(new FormData(e.currentTarget)) }).then((ok) => { if (ok) { setTaking(null); router.refresh() } }) }}>
                <MyName name={name} />
                {clubs.length > 0 && <label className="field"><span>{t('wish.with')}</span><select name="club"><option value="">{t('wish.alone')}</option>{clubs.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>}
                <button className="btn solid" style={{ justifySelf: 'start' }} disabled={!!busy}>{t('club.claim')}</button>
              </form>
            )}
          </li>))}</ul>
      </section>
      <form className="panel stack" onSubmit={(e) => { e.preventDefault(); void run('ask', () => api<Asked[]>('/api/requests', { json: w })).then((ok) => { if (ok) { setW({ title: '', author: '', language: w.language, detail: '' }); setTold(t('wish.asked')); scrollTo({ top: 0 }) } }) }}>
        <h2>{t('wish.title')}</h2>
        <p className="hint">{t('wish.hint')}</p>
        <label className="field"><span>{t('wish.language')}</span><select value={w.language} onChange={(e) => setW({ ...w, language: e.target.value as Lang })}>{Object.entries(LANGUAGES).map(([c, l]) => <option key={c} value={c}>{l.name}</option>)}</select></label>
        {mic.state === 'on' ? <button type="button" className="btn solid rec" style={{ justifySelf: 'start' }} ref={mic.meter} onClick={mic.stop}><Square aria-hidden fill="currentColor" />{t('recall.done')}</button>
          : <button type="button" className={`btn${busy === 'hear' ? ' busy' : ''}`} style={{ justifySelf: 'start' }} aria-busy={busy === 'hear'} disabled={!!busy || mic.state === 'asking'} onClick={() => void speak()}><Mic aria-hidden />{t('wish.speak')}</button>}
        <label className="field"><span>{t('club.bookTitle')}</span><input className="input" ref={titleBox} required maxLength={120} value={w.title} onChange={(e) => setW({ ...w, title: e.target.value })} lang={tag(w.language)} /></label>
        <label className="field"><span>{t('add.author')}</span><input className="input" maxLength={80} value={w.author} onChange={(e) => setW({ ...w, author: e.target.value })} lang={tag(w.language)} /></label>
        <label className="field"><span>{t('wish.detail')}</span><textarea className="input" rows={2} maxLength={300} value={w.detail} onChange={(e) => setW({ ...w, detail: e.target.value })} /></label>
        <button className={`btn solid${busy === 'ask' ? ' busy' : ''}`} style={{ justifySelf: 'start' }} disabled={!!busy}><Send aria-hidden />{t('wish.send')}</button>
      </form>
      {adding && <AddPage language={adding.language} previousId={null} to={{ request: adding.id, title: adding.title, author: adding.author }} onClose={() => setAdding(null)} />}
    </>
  )
}
