import { CircleCheck, CircleDashed } from 'lucide-react'
import type { Metadata } from 'next'
import { Card } from '@/components/Card'
import { Mast } from '@/components/Mast'
import { Reminder } from '@/components/Reminder'
import type { Key } from '@/lib/i18n'
import { fill } from '@/lib/i18n-client'
import { LANGUAGES, tag, type Lang } from '@/lib/languages'
import { BADGES, mine } from '@/lib/me'
import { currentReader } from '@/lib/session'
import { uiLanguage, words } from '@/lib/ui'

export const metadata: Metadata = { title: 'Your reading', robots: { index: false } }

export default async function Page() {
  const [ui, t, reader] = await Promise.all([uiLanguage(), words(), currentReader()]), me = await mine(reader ?? '')
  const rows = (['pages', 'minutes', 'days', 'points', 'words'] as const).map((k) => [t[`me.${k}`], me[k]] as const)
  return (
    <>
      <Mast ui={ui} />
      <main className="plainpage" id="main">
        <div className="stack"><h1 className="big">{t['me.title']}</h1><p>{t['me.private']}</p></div>
        <dl className="numbers">
          {rows.map(([name, n]) => <div key={name}><dt>{name}</dt><dd>{n}</dd></div>)}
          {me.languages.length > 0 && <div><dt>{t['me.languages']}</dt><dd className="names">{me.languages.map((l, i) => <span key={l} lang={tag(l)}>{i > 0 && ', '}{LANGUAGES[l].name}</span>)}</dd></div>}
        </dl>
        <section className="stack" aria-labelledby="pace" style={{ gap: 8 }}>
          <h2 id="pace">{t['me.pace']}</h2>
          {me.pace ? <dl className="numbers"><div><dt>{t['me.last']}</dt><dd>{me.pace.now}</dd></div>{me.pace.before !== null && <div><dt>{t['me.before']}</dt><dd>{me.pace.before}</dd></div>}</dl> : <p>{t['me.paceNone']}</p>}
          <p className="hint">{t['me.paceNote']}</p>
        </section>
        <section className="shelf inpage" aria-labelledby="firsts">
          <h2 id="firsts">{t['me.firsts']}</h2>
          <ul>{BADGES.map((b) => <li key={b}><div>{t[`me.badge.${b}` as Key]}</div><span className="first-mark">{me.badges[b] ? <CircleCheck aria-hidden /> : <CircleDashed aria-hidden />}{t[me.badges[b] ? 'me.done' : 'me.open']}</span></li>)}</ul>
        </section>
        {me.year.pages > 0 && <Card title={t['me.card']} lines={[fill(t['me.year'], { year: me.year.year, n: me.year.pages, m: me.year.minutes })]} language={(ui === 'en' ? 'en' : `${ui}-IN`) as Lang} book="" author="" />}
        {process.env.VAPID_PUBLIC_KEY && <Reminder vapid={process.env.VAPID_PUBLIC_KEY} ui={ui} />}
      </main>
    </>
  )
}
