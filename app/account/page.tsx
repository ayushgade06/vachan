import type { Metadata } from 'next'
import { Account } from '@/components/Account'
import { Mast } from '@/components/Mast'
import { canSignIn } from '@/lib/auth'
import { db } from '@/lib/db'
import { currentReader } from '@/lib/session'
import { uiLanguage, words } from '@/lib/ui'

export const metadata: Metadata = { title: 'Your account' }

export default async function Page() {
  const [ui, t, reader] = await Promise.all([uiLanguage(), words(), currentReader()])
  const [me] = reader ? await db()`select user_id from people where reader_id = ${reader}` : []
  return <><Mast ui={ui} /><main className="plainpage" id="main"><h1 className="big">{t['account.title']}</h1><Account signedIn={!!me?.user_id} can={canSignIn()} /></main></>
}
