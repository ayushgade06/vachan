'use client'
import { Camera } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { LANGUAGES, type Lang, tag } from '@/lib/languages'
import type { Key } from '@/lib/i18n-client'
import { api, useSay, useT } from './client'

const RIGHTS = ['public-domain', 'open-licence', 'own-work'] as const

export function AddPage({ language, previousId, to, onClose }: { language: Lang; previousId: string | null; to?: { clubPage?: string; request?: string; title: string; author: string }; onClose: () => void }) {
  const t = useT(), say = useSay(), router = useRouter()
  const dialog = useRef<HTMLDialogElement>(null)
  const [typing, setTyping] = useState(false)
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  useEffect(() => { dialog.current?.showModal() }, [])

  async function send(form: FormData) {
    setBusy(true); setProblem('')
    try {
      const file = form.get('file')
      if (!typing && file instanceof File && file.type.startsWith('image/') && file.size > 1_500_000) form.set('file', await shrink(file))
      if (previousId) form.set('previousId', previousId)
      if (to?.clubPage) form.set('clubPage', to.clubPage)
      if (to?.request) form.set('request', to.request)
      const { pageId } = await api<{ pageId: string }>('/api/pages', { method: 'POST', body: form })
      router.push(`/read/${pageId}`)
    } catch (e) { setProblem(say(e)); setBusy(false) }
  }
  return (
    <dialog ref={dialog} onClose={onClose} aria-labelledby="add-title">
      <form onSubmit={(e) => { e.preventDefault(); void send(new FormData(e.currentTarget)) }}>
        <h2 id="add-title">{t('add.title')}</h2>
        {typing ? (
          <label className="field"><span>{t('add.text')}</span><textarea className="input" name="text" required maxLength={6000} rows={6} autoFocus lang={tag(language)} style={{ fontFamily: 'var(--book)', maxHeight: '38dvh' }} /></label>
        ) : (
          <div className="field">
            <label className="btn" style={{ minHeight: 76, position: 'relative' }}>
              <Camera aria-hidden />{name ? t('add.chosen', { name }) : t('add.photo')}
              <input type="file" name="file" required accept="image/jpeg,image/png,application/pdf" onChange={(e) => setName(e.target.files?.[0]?.name ?? '')} style={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer' }} />
            </label>
            <small>{t('add.photoHint')}</small>
          </div>
        )}
        <button type="button" className="btn quiet" style={{ justifySelf: 'start', marginLeft: -12 }} onClick={() => setTyping(!typing)}>{typing ? t('add.photo') : t('add.type')}</button>
        <label className="field"><span>{t('add.language')}</span>
          <select name="language" defaultValue={language}>{Object.entries(LANGUAGES).map(([c, l]) => <option key={c} value={c}>{l.name}</option>)}</select>
        </label>
        <label className="field"><span>{t('add.book')}</span><input className="input" name="title" maxLength={160} defaultValue={to?.title} /></label>
        <label className="field"><span>{t('add.author')}</span><input className="input" name="author" maxLength={80} defaultValue={to?.author} /></label>
        <fieldset>
          <legend>{t('add.rights')}</legend>
          {RIGHTS.map((r) => <label className="choice" key={r}><input type="radio" name="rightsBasis" value={r} required /><span>{t(`add.rights.${r}` as Key)}</span></label>)}
          <p className="hint">{t('add.rightsHint')}</p>
        </fieldset>
        {problem && <p className="problem" role="alert">{problem}</p>}
        <div className="foot">
          <button type="button" className="btn" onClick={() => dialog.current?.close()}>{t('app.cancel')}</button>
          <button className={`btn solid${busy ? ' busy' : ''}`} aria-busy={busy} disabled={busy}>{t('add.submit')}</button>
        </div>
      </form>
    </dialog>
  )
}

/** A phone photo is often 8 MB. 2400 pixels on the long side is plenty for reading print, and turns it upright too. */
async function shrink(file: File): Promise<File> {
  const image = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => null)
  if (!image) return file
  const k = Math.min(1, 2400 / Math.max(image.width, image.height))
  const canvas = new OffscreenCanvas(Math.round(image.width * k), Math.round(image.height * k))
  canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height)
  return new File([await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.88 })], 'page.jpg', { type: 'image/jpeg' })
}
