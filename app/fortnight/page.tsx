import type { Metadata } from 'next'
import Link from 'next/link'
import { Mast } from '@/components/Mast'
import { Report } from '@/components/Report'
import { running, table } from '@/lib/contest'
import { fill } from '@/lib/i18n-client'
import { tag } from '@/lib/languages'
import { uiLanguage, words } from '@/lib/ui'

export const metadata: Metadata = { title: 'New Year reading fortnight', description: 'Clubs read aloud together from 28 December 2026 to 10 January 2027. No person is ranked.' }

export default async function Page() {
  const [ui, t, clubs] = await Promise.all([uiLanguage(), words(), table()])
  return (
    <>
      <Mast ui={ui} />
      <main className="plainpage" id="main">
        <div className="stack">
          <h1 className="big">{t['fort.title']}</h1>
          <p>{t['fort.when']}</p>
          <p className="label">{t[running() ? 'fort.now' : 'fort.over']}</p>
          <p>{t['fort.lead']}</p>
          <p className="hint">{t['fort.rules']}</p>
        </div>
        <section className="shelf inpage" aria-labelledby="clubs">
          <h2 id="clubs">{t['fort.clubs']}</h2>
          {!clubs.length && <p>{t['fort.none']}</p>}
          <ol>{clubs.map((c) => (
            <li key={c.id}><div><b><Link href={`/club/${c.id}`}>{c.name}</Link></b><span className="hint" lang={tag(c.language)}>{c.title}</span><span className="hint">{fill(t['fort.pages'], { n: c.pages })}. {fill(t['fort.told'], { n: c.told })}.</span></div><strong>{fill(t['fort.points'], { n: c.points })}</strong><Report kind="club" target={c.id} name={c.name} /></li>
          ))}</ol>
        </section>
        <div className="stack"><p>{t['fort.how']} {t['fort.first']}</p><Link className="btn" style={{ justifySelf: 'start' }} href="/club/new">{t['club.start']}</Link></div>
      </main>
    </>
  )
}
