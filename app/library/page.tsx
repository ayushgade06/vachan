import { Headphones, Search } from 'lucide-react'
import type { Metadata } from 'next'
import Link from 'next/link'
import { Mast } from '@/components/Mast'
import { Report } from '@/components/Report'
import { fill } from '@/lib/i18n-client'
import { LANGUAGES, tag } from '@/lib/languages'
import { library } from '@/lib/library'
import { uiLanguage, words } from '@/lib/ui'

export const metadata: Metadata = { title: 'Library', description: 'Talking pages and books that their readers have opened to everyone.' }

export default async function Page({ searchParams }: { searchParams: Promise<{ language?: string; title?: string }> }) {
  const q = await searchParams, one = (v: unknown) => (typeof v === 'string' ? v : '')
  const [ui, t, list] = await Promise.all([uiLanguage(), words(), library({ language: one(q.language), title: one(q.title) })])
  return (
    <>
      <Mast ui={ui} />
      <main className="plainpage" id="main">
        <div className="stack"><h1 className="big">{t['library.title']}</h1><p>{t['library.lead']}</p><p><Link href="/requests">{t['library.ask']}</Link></p></div>
        <form className="stack" role="search">
          <label className="field"><span>{t['library.search']}</span><input className="input" name="title" defaultValue={one(q.title)} maxLength={80} /></label>
          <label className="field"><span>{t['add.language']}</span><select name="language" defaultValue={one(q.language)}><option value="">{t['library.any']}</option>{Object.entries(LANGUAGES).map(([c, l]) => <option key={c} value={c}>{l.name}</option>)}</select></label>
          <button className="btn" style={{ justifySelf: 'start' }}><Search aria-hidden />{t['library.find']}</button>
        </form>
        <section className="shelf inpage" aria-labelledby="found">
          <h2 id="found">{fill(t['library.found'], { n: list.length })}</h2>
          {!list.length && <p>{t['library.none']}</p>}
          <ul>{list.map((e) => (
            <li key={e.id}>
              <div>
                <b lang={tag(e.language)}>{e.title}</b>
                <span className="hint"><span lang={tag(e.language)}>{[e.kind === 'page' && e.book !== e.title && e.book, e.author].filter(Boolean).join(', ')}</span>{' · '}{LANGUAGES[e.language].name}, {fill(t['library.minutes'], { n: e.minutes })}{e.kind === 'club' && `, ${fill(t['library.pages'], { n: e.pages })}`}</span>
                <span className="hint">{e.synthetic ? t['club.computer'] : e.kind === 'club' ? fill(t['library.club'], { name: e.name }) : e.reader ? fill(t['listen.readBy'], { name: e.reader }) : ''}{e.checked && ` ${t['ears.checked']}`}</span>
              </div>
              <Link className="btn" href={e.kind === 'club' ? `/club/${e.id}/listen` : `/listen/${e.id}`} aria-label={`${t['library.listen']}: ${e.title}`}><Headphones aria-hidden />{t['library.listen']}</Link>
              <Report kind={e.kind} target={e.id} name={e.title} />
            </li>
          ))}</ul>
        </section>
      </main>
    </>
  )
}
