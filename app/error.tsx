'use client'
import { useT } from '@/components/client'

export default function Failed({ retry }: { error: Error; retry: () => void }) {
  const t = useT()
  return <main className="plainpage" id="main"><h1 className="big">{t('error.generic')}</h1><button className="btn solid" style={{ justifySelf: 'start' }} onClick={retry}>{t('app.retry')}</button></main>
}
