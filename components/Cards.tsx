'use client'
import { tag } from '@/lib/languages'
import { AudioLines, Check, Mic, Pause, Play, X } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import type { Key } from '@/lib/i18n-client'
import type { MarkView, PageView, SentenceView } from '@/lib/view'
import { useT, type useSound } from './client'

type Sound = ReturnType<typeof useSound>

export function PlayButton({ src, sound, children }: { src: string; sound: Sound; children: ReactNode }) {
  const on = sound.playing === src
  return <button className="btn" onClick={() => sound.toggle(src)}>{on ? <Pause aria-hidden /> : <Play aria-hidden />}{children}</button>
}

/** "The page says X. I heard Y." The reader decides; nothing changes on the page without them. */
export function MarkCard({ mark, page, sentence, sound, repairing, problem, onClose, onAgain, onSettle }: {
  mark: MarkView; page: PageView; sentence: SentenceView; sound: Sound; repairing: boolean; problem: string
  onClose: () => void; onAgain: () => void; onSettle: (action: 'keep' | 'page_error' | 'repair', text?: string) => void
}) {
  const t = useT(), lang = tag(page.language)
  const pageWrong = mark.verdict === 'page_error'
  const primary = 'btn solid'
  const fix = mark.verdict === 'extra' ? t('mark.addWord') : mark.heard ? t('mark.fixPage', { word: mark.heard }) : t('mark.removeWord')
  const fixPage = <button className={pageWrong ? primary : 'btn'} disabled={repairing} onClick={() => onSettle('page_error', mark.heard)}>{fix}</button>
  return (
    <section className="card" data-for={mark.id} aria-labelledby="mark-title">
      <header><h2 id="mark-title">{t(`mark.${mark.verdict}` as Key)}</h2><button className="x" aria-label={t('app.close')} onClick={onClose}><X aria-hidden /></button></header>
      <dl className="pair">
        <div><dt>{t('mark.says')}</dt><dd lang={lang} className={mark.page ? '' : 'none'}>{mark.page || t('mark.nothing')}</dd></div>
        <div><dt>{t('mark.heard')}</dt><dd lang={lang} className={mark.heard ? '' : 'none'}>{mark.heard || t('mark.nothing')}</dd></div>
      </dl>
      {page.hasPhoto && page.photoType !== 'application/pdf' && sentence.box && <Crop page={page} sentence={sentence} word={mark.word} />}
      <PlayButton sound={sound} src={`/api/pages/${page.id}/sentences/${sentence.id}/audio?word=${mark.word}`}>{t('mark.replay')}</PlayButton>
      {problem && <p className="problem" role="alert">{problem}</p>}
      <div className="acts">
        {pageWrong && fixPage}
        <button className={pageWrong ? 'btn' : primary} disabled={repairing} onClick={onAgain}><Mic aria-hidden />{t('mark.again')}</button>
        <button className={`btn${repairing ? ' busy' : ''}`} aria-busy={repairing} disabled={repairing} onClick={() => onSettle('repair')}><AudioLines aria-hidden />{repairing ? t('mark.repairing') : t('mark.repair')}</button>
        <button className="btn" disabled={repairing} onClick={() => onSettle('keep')}><Check aria-hidden />{mark.verdict === 'extra' ? t('mark.leave') : t('mark.keep')}</button>
        {!pageWrong && fixPage}
      </div>
    </section>
  )
}

/** One sentence: hear it, read it again, and compare what it was with what it is. */
export function SentenceCard({ pageId, sentence, sound, recording, checking, lang, onClose, onAgain, onNext }: {
  pageId: string; sentence: SentenceView; sound: Sound; recording: boolean; checking: boolean; lang: string; onClose: () => void; onAgain: () => void; onNext?: () => void
}) {
  const t = useT(), src = `/api/pages/${pageId}/sentences/${sentence.id}/audio`
  if (recording) return (
    <section className="card plain" data-for={sentence.id} aria-labelledby="again-title">
      <header><h2 id="again-title">{t('again.title')}</h2><button className="x" aria-label={t('app.cancel')} onClick={onClose}><X aria-hidden /></button></header>
      <p className="book" lang={lang} style={{ color: 'var(--ink)', fontSize: '1.3rem', lineHeight: 1.8 }}>{sentence.text}</p>
      <p className={`hint${checking ? ' busy' : ''}`} style={{ paddingBottom: 8 }}>{checking ? t('desk.catching') : t('again.ready')}</p>
    </section>
  )
  return (
    <section className="card plain" data-for={sentence.id} aria-labelledby="sentence-title">
      <header><h2 id="sentence-title">{sentence.fixed ? t(sentence.fixed === 'repaired' ? 'again.fixed' : 'again.reread') : t('check.sentence', { n: '' }).trim()}</h2><button className="x" aria-label={t('app.close')} onClick={onClose}><X aria-hidden /></button></header>
      <div className={sentence.hasBefore ? 'pair' : 'acts'}>
        {sentence.hasBefore && <PlayButton sound={sound} src={`${src}?take=before`}>{t('again.before')}</PlayButton>}
        <PlayButton sound={sound} src={src}>{sentence.hasBefore ? t('again.after') : t('desk.play')}</PlayButton>
      </div>
      <button className="btn" onClick={onAgain}><Mic aria-hidden />{t('mark.again')}</button>
      {onNext && <button className="btn solid" onClick={onNext}>{t('mark.next')}</button>}
    </section>
  )
}

/** The line of the photo where this word was printed. The line is estimated from the text before it. Pages added before 28 December 2026 have one box for a whole paragraph. */
function Crop({ page, sentence, word }: { page: PageView; sentence: SentenceView; word: number }) {
  const t = useT()
  const [top, setTop] = useState<number | null>(null)
  const [x0, y0, x1, y1] = sentence.box as [number, number, number, number]
  const same = page.sentences.filter((s) => String(s.box) === String(sentence.box))
  const all = same.reduce((n, s) => n + s.text.length + 1, 0)
  const before = same.slice(0, same.indexOf(sentence)).reduce((n, s) => n + s.text.length + 1, 0) + sentence.words.slice(0, word).join(' ').length
  return (
    <figure>
      <div style={{ position: 'relative', height: 92, overflow: 'hidden', border: '1px solid var(--line)', borderRadius: 6, background: '#fff' }}>
        <img src={`/api/pages/${page.id}/photo`} alt="" style={{ position: 'absolute', maxWidth: 'none', width: `${100 / (x1 - x0)}%`, left: `${(-100 * x0) / (x1 - x0)}%`, top: top ?? 0, visibility: top === null ? 'hidden' : 'visible' }}
          onLoad={(e) => { const h = e.currentTarget.offsetHeight, y = (y0 + ((before + 0.5) / all) * (y1 - y0)) * h; setTop(Math.min(0, 46 - y)) }} />
      </div>
      <figcaption className="hint">{t('mark.photo')}</figcaption>
    </figure>
  )
}
