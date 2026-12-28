import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { Mast } from '@/components/Mast'
import { classByCode, cleanCode } from '@/lib/clubs'
import { uiLanguage, words } from '@/lib/ui'

export const metadata: Metadata = { title: 'Join a class', referrer: 'no-referrer' }

export default async function Page({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  const code = cleanCode((await searchParams).code), found = await classByCode(code)
  if (found) redirect(found)
  const [ui, t] = await Promise.all([uiLanguage(), words()])
  return (
    <>
      <Mast ui={ui} />
      <main className="plainpage" id="main">
        <h1 className="big">{t['class.title']}</h1>
        <form className="stack">
          {code && <p className="problem" role="alert">{t['class.wrong']}</p>}
          <label className="field"><span>{t['class.code']}</span><input className="input" name="code" required maxLength={20} autoComplete="off" autoCapitalize="characters" spellCheck={false} defaultValue={code} style={{ maxWidth: 280, letterSpacing: '0.15em' }} /><small>{t['class.codeHint']}</small></label>
          <button className="btn solid" style={{ justifySelf: 'start' }}>{t['class.go']}</button>
        </form>
        <p className="hint">{t['class.rule']}</p>
      </main>
    </>
  )
}
