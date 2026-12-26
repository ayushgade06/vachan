import Link from 'next/link'
import { Mast } from '@/components/Mast'
import { uiLanguage, words } from '@/lib/ui'

export default async function NotFound() {
  const t = await words()
  return <><Mast ui={await uiLanguage()} /><main className="plainpage" id="main"><h1 className="big">{t['app.missing']}</h1><p>{t['app.missingHint']}</p><Link className="btn solid" style={{ justifySelf: 'start' }} href="/">{t['app.home']}</Link></main></>
}
