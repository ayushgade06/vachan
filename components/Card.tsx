'use client'
import { Download, Share2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { tag, type Lang } from '@/lib/languages'
import { useT } from './client'

const W = 1080, H = 1350, EDGE = 96

/** A picture to share: one line of the page, chosen by the reader. It is drawn in the browser and sent nowhere. */
export function Card({ lines, language, book, author, title }: { lines: string[]; language: Lang; book: string; author: string; title?: string }) {
  const t = useT(), canvas = useRef<HTMLCanvasElement>(null), [at, setAt] = useState(0), [canShare, setCanShare] = useState(false)
  const said = t('card.said'), line = lines[at]
  useEffect(() => { setCanShare(!!navigator.canShare?.({ files: [new File([], 'a.png', { type: 'image/png' })] })) }, [])
  useEffect(() => {
    let on = true
    const el = canvas.current!, c = el.getContext('2d')!, css = getComputedStyle(el)
    const serif = css.fontFamily, sans = getComputedStyle(document.body).fontFamily
    const wrap = (text: string, font: string) => {
      c.font = font
      return text.split(/\s+/).reduce<string[]>((rows, w) => {
        const longer = rows.length ? `${rows.at(-1)} ${w}` : w
        return rows.length && c.measureText(longer).width <= W - 2 * EDGE ? [...rows.slice(0, -1), longer] : [...rows, w]
      }, [])
    }
    const draw = () => {
      if (!on) return
      el.lang = tag(language)
      c.fillStyle = '#14213d'; c.fillRect(0, 0, W, H)
      c.textBaseline = 'alphabetic'
      const foot = wrap(said, `400 36px ${sans}`), source = [book, author].filter(Boolean).join(', ')
      const room = H - 2 * EDGE - 200 - foot.length * 54 - 120
      let size = 92, rows: string[] = []
      do { size -= 4; rows = wrap(line, `400 ${size}px ${serif}`) } while (size > 28 && (rows.length * size * 1.6 > room || rows.some((r) => c.measureText(r).width > W - 2 * EDGE)))
      c.fillStyle = '#f4f6f5'
      rows.forEach((r, i) => c.fillText(r, EDGE, EDGE + size * 1.1 + i * size * 1.6))
      let y = EDGE + size * 1.1 + rows.length * size * 1.6 + 24
      c.fillStyle = '#c9d2e3'
      for (const r of wrap(source, `400 40px ${serif}`).slice(0, 2)) { c.fillText(r, EDGE, y); y += 60 }
      c.font = `400 36px ${sans}`
      foot.forEach((r, i) => c.fillText(r, EDGE, H - EDGE - 90 - (foot.length - 1 - i) * 54))
      c.fillStyle = '#f4f6f5'; c.font = `400 52px ${serif}`; c.fillText('वाचन', EDGE, H - EDGE)
      c.font = `400 32px ${sans}`; c.textAlign = 'right'; c.fillText(location.host, W - EDGE, H - EDGE); c.textAlign = 'left'
    }
    // Canvas does not wait for a typeface by itself.
    void Promise.all([document.fonts.load(`92px ${serif}`, line + book + author), document.fonts.load(`36px ${sans}`, said)]).then(draw, draw)
    return () => { on = false }
  }, [line, language, book, author, said])

  const send = () => canvas.current!.toBlob((blob) => {
    if (!blob) return
    const file = new File([blob], 'vachan.png', { type: 'image/png' })
    if (canShare) return void navigator.share({ files: [file] }).catch(() => {})
    const url = URL.createObjectURL(blob)
    Object.assign(document.createElement('a'), { href: url, download: file.name }).click()
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
  })
  return (
    <section className="stack" aria-labelledby="card">
      <h2 id="card">{title ?? t('card.title')}</h2>
      {lines.length > 1 && <label className="field"><span>{t('card.line')}</span>
        <select value={at} onChange={(e) => setAt(Number(e.target.value))} lang={tag(language)}>{lines.map((l, i) => <option key={i} value={i}>{l}</option>)}</select>
      </label>}
      <canvas ref={canvas} className="sharecard" width={W} height={H} role="img" aria-label={`${line} ${[book, author].filter(Boolean).join(', ')}. ${said}`} />
      <button className="btn" style={{ justifySelf: 'start' }} onClick={send}>{canShare ? <Share2 aria-hidden /> : <Download aria-hidden />}{t(canShare ? 'card.send' : 'card.save')}</button>
    </section>
  )
}
