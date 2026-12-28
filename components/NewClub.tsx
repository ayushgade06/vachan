'use client'
import { Users } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { LANGUAGES, tag, type Lang } from '@/lib/languages'
import { api, useSay, useT } from './client'

type Book = { id: string; title: string; author: string; language: Lang; pages: string[] }

export function MyName({ name }: { name: string }) {
  const t = useT()
  return name ? null : <label className="field"><span>{t('club.myName')}</span><input className="input" name="myName" required minLength={2} maxLength={40} autoComplete="nickname" /><small>{t('club.myNameHint')}</small></label>
}

export function NewClub({ books, language, name }: { books: Book[]; language: Lang; name: string }) {
  const t = useT(), say = useSay(), router = useRouter()
  const [book, setBook] = useState(books.find((b) => b.language === language)?.id ?? books[0].id)
  const [classroom, setClassroom] = useState(false), [busy, setBusy] = useState(false), [problem, setProblem] = useState('')
  async function start(form: FormData) {
    setBusy(true); setProblem('')
    try { const { id } = await api<{ id: string }>('/api/clubs', { json: Object.fromEntries(form) }); router.push(`/club/${id}`) } catch (e) { setProblem(say(e)); setBusy(false) }
  }
  return (
    <form className="stack" onSubmit={(e) => { e.preventDefault(); void start(new FormData(e.currentTarget)) }}>
      <label className="field"><span>{t('club.name')}</span><input className="input" name="name" required minLength={2} maxLength={60} /></label>
      <label className="field"><span>{t('club.book')}</span>
        <select name="book" value={book} onChange={(e) => setBook(e.target.value)}>
          {books.map((b) => <option key={b.id} value={b.id} lang={tag(b.language)}>{b.title} · {LANGUAGES[b.language].name} · {b.pages.length}</option>)}
          <option value="">{t('club.ownBook')}</option>
        </select>
        <small>{t('club.bookHint')}</small>
      </label>
      {!book && <>
        <label className="field"><span>{t('club.bookTitle')}</span><input className="input" name="title" required maxLength={120} /></label>
        <label className="field"><span>{t('add.author')}</span><input className="input" name="author" maxLength={80} /></label>
        <label className="field"><span>{t('add.language')}</span><select name="language" defaultValue={language}>{Object.entries(LANGUAGES).map(([c, l]) => <option key={c} value={c}>{l.name}</option>)}</select></label>
        <label className="field"><span>{t('club.pageCount')}</span><input className="input" name="pages" type="number" required min={1} max={40} defaultValue={5} /></label>
      </>}
      <MyName name={name} />
      <label className="choice"><input type="checkbox" name="classroom" value="yes" checked={classroom} onChange={(e) => setClassroom(e.target.checked)} /><span>{t('class.check')}<br /><small className="hint">{t('class.hint')}</small></span></label>
      {classroom && <p className="label">{t('class.rule')}</p>}
      {problem && <p className="problem" role="alert">{problem}</p>}
      <button className={`btn solid${busy ? ' busy' : ''}`} style={{ justifySelf: 'start' }} aria-busy={busy} disabled={busy}><Users aria-hidden />{t('club.start')}</button>
    </form>
  )
}
