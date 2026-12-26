'use client'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { LANGUAGES } from '@/lib/languages'
import { useT } from './client'

export function Mast({ ui, listen = false }: { ui: string; listen?: boolean }) {
  const t = useT(), router = useRouter()
  return (
    <header className="mast">
      <a className="skip" href="#main">{t('app.skip')}</a>
      <Link className="name" href="/" lang="hi">वाचन<span className="sr"> Vachan</span></Link>
      {!listen && <Link className="link wide-only" href="/accuracy">{t('app.accuracy')}</Link>}
      <label>
        <span className="sr">{t('app.language')}</span>
        <select value={ui} onChange={(e) => { document.cookie = `vachan_ui=${e.target.value}; path=/; max-age=31536000; samesite=lax`; router.refresh() }}>
          <option value="en">English</option>
          {Object.entries(LANGUAGES).map(([code, l]) => <option key={code} value={code.slice(0, 2)}>{l.name}</option>)}
        </select>
      </label>
    </header>
  )
}
