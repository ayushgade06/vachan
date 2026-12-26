// EPUB 3 with Media Overlays: text and the reader's voice, sentence by sentence.

import { strToU8, zipSync, type Zippable } from 'fflate'
import type { TimelineItem, WordNote } from './db.ts'

export type Section = { text: string; audio: Uint8Array; seconds: number }
export type Book = {
  id: string; title: string; bookTitle: string; author: string; language: string; reader: string
  sourceUrl: string | null; rights: string; synthetic: boolean; modified: Date
  timeline: TimelineItem[]; audio: Uint8Array; seconds: number
  previously: Section | null
  picture?: string; words?: WordNote[] // written by AI, and labelled as such
  labels: { notes?: string; picture?: string; words?: string; ai?: string; previously: string; about: string; contents: string; readBy: string; source: string; rights: string; repairs: string; noRepairs: string }
}

export const esc = (s: string) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
const clock = (s: number) => `${s.toFixed(3)}s`

export function buildEpub(b: Book): Uint8Array<ArrayBuffer> {
  const lang = esc(b.language)
  const xhtml = (title: string, body: string) => `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="${lang}" xml:lang="${lang}">
<head><title>${esc(title)}</title><link rel="stylesheet" type="text/css" href="style.css"/></head>
<body>${body}</body>
</html>`
  const smil = (doc: string, pars: { id: string; audio: string; start: number; end: number }[]) => `<?xml version="1.0" encoding="UTF-8"?>
<smil xmlns="http://www.w3.org/ns/SMIL" xmlns:epub="http://www.idpf.org/2007/ops" version="3.0"><body><seq id="seq" epub:textref="${doc}">
${pars.map((p, i) => `<par id="par${i + 1}"><text src="${doc}#${p.id}"/><audio src="${p.audio}" clipBegin="${clock(p.start)}" clipEnd="${clock(p.end)}"/></par>`).join('\n')}
</seq></body></smil>`

  const paragraphs = new Map<number, string[]>()
  b.timeline.forEach((t, i) => {
    const list = paragraphs.get(t.paragraph) ?? []
    list.push(`<span id="s${i + 1}">${esc(t.text)}</span>`)
    paragraphs.set(t.paragraph, list)
  })
  const repaired = b.timeline.filter((t) => t.repaired)
  const overlaySeconds = b.timeline.reduce((n, t) => n + (t.end - t.start), 0)
  const { picture = '', words = [], labels } = b, notes = !!picture || words.length > 0
  const prevSeconds = b.previously?.seconds ?? 0

  const files: Zippable = {
    // First and uncompressed, as the container format requires.
    mimetype: [strToU8('application/epub+zip'), { level: 0 }],
    'META-INF/container.xml': strToU8('<?xml version="1.0" encoding="UTF-8"?>\n<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="EPUB/package.opf" media-type="application/oebps-package+xml"/></rootfiles></container>'),
    'EPUB/style.css': strToU8('body{margin:1.5em;line-height:1.8}h1{font-size:1.4em}p{margin:0 0 1em}.-epub-media-overlay-active{background:#14213d;color:#fff}'),
    'EPUB/page.xhtml': strToU8(xhtml(b.title, `<section epub:type="bodymatter chapter" role="doc-chapter" aria-labelledby="title"><h1 id="title">${esc(b.title)}</h1>${[...paragraphs.values()].map((p) => `<p>${p.join(' ')}</p>`).join('\n')}</section>`)),
    'EPUB/page.smil': strToU8(smil('page.xhtml', b.timeline.map((t, i) => ({ id: `s${i + 1}`, audio: 'audio/page.mp3', start: t.start, end: t.end })))),
    'EPUB/audio/page.mp3': [new Uint8Array(b.audio), { level: 0 }],
    'EPUB/about.xhtml': strToU8(xhtml(b.labels.about, `<section aria-labelledby="about"><h1 id="about">${esc(b.labels.about)}</h1>
<p>${esc([b.bookTitle, b.author].filter(Boolean).join(', '))}</p>
<p>${esc(b.labels.readBy)}</p>
${b.sourceUrl ? `<p>${esc(b.labels.source)}: <a href="${esc(b.sourceUrl)}">${esc(b.sourceUrl)}</a></p>` : ''}
<p>${esc(b.labels.rights)}: ${esc(b.rights)}</p>
<p>${esc(repaired.length ? b.labels.repairs : b.labels.noRepairs)}</p>
${repaired.length ? `<ol>${repaired.map((t) => `<li>${esc(t.text)}</li>`).join('')}</ol>` : ''}</section>`)),
    'EPUB/nav.xhtml': strToU8(xhtml(b.labels.contents, `<nav epub:type="toc" role="doc-toc" aria-labelledby="toc"><h1 id="toc">${esc(b.labels.contents)}</h1><ol>${b.previously ? `<li><a href="previously.xhtml">${esc(b.labels.previously)}</a></li>` : ''}<li><a href="page.xhtml">${esc(b.title)}</a></li>${notes ? `<li><a href="notes.xhtml">${esc(labels.notes!)}</a></li>` : ''}<li><a href="about.xhtml">${esc(b.labels.about)}</a></li></ol></nav>`)),
  }
  if (notes) files['EPUB/notes.xhtml'] = strToU8(xhtml(labels.notes!, `<section aria-labelledby="notes"><h1 id="notes">${esc(labels.notes!)}</h1><p>${esc(labels.ai!)}</p>
${picture ? `<h2>${esc(labels.picture!)}</h2><p>${esc(picture)}</p>` : ''}
${words.length ? `<h2>${esc(labels.words!)}</h2><dl>${words.map((w) => `<dt>${esc(w.word)}</dt><dd>${esc(w.meaning)}${w.source ? ` <a href="${esc(w.source)}">${esc(labels.source)}: ${esc(new URL(w.source).hostname)}</a>` : ''}</dd>`).join('')}</dl>` : ''}</section>`))
  if (b.previously) {
    files['EPUB/previously.xhtml'] = strToU8(xhtml(b.labels.previously, `<section aria-labelledby="prev"><h1 id="prev">${esc(b.labels.previously)}</h1><p id="p1">${esc(b.previously.text)}</p></section>`))
    files['EPUB/previously.smil'] = strToU8(smil('previously.xhtml', [{ id: 'p1', audio: 'audio/previously.mp3', start: 0, end: b.previously.seconds }]))
    files['EPUB/audio/previously.mp3'] = [new Uint8Array(b.previously.audio), { level: 0 }]
  }
  files['EPUB/package.opf'] = strToU8(`<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id" xml:lang="${lang}">
<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
<dc:identifier id="id">urn:uuid:${esc(b.id)}</dc:identifier>
<dc:title>${esc(b.title)}</dc:title>
<dc:language>${lang}</dc:language>
${b.author ? `<dc:creator id="author">${esc(b.author)}</dc:creator><meta refines="#author" property="role" scheme="marc:relators">aut</meta>` : ''}
${b.reader ? `<dc:contributor id="reader">${esc(b.reader)}</dc:contributor><meta refines="#reader" property="role" scheme="marc:relators">nrt</meta>` : ''}
<dc:rights>${esc(b.rights)}</dc:rights>
${b.sourceUrl ? `<dc:source>${esc(b.sourceUrl)}</dc:source>` : ''}
<meta property="dcterms:modified">${b.modified.toISOString().slice(0, 19)}Z</meta>
<meta property="media:duration" refines="#page-overlay">${clock(overlaySeconds)}</meta>
${b.previously ? `<meta property="media:duration" refines="#previously-overlay">${clock(prevSeconds)}</meta>` : ''}
<meta property="media:duration">${clock(overlaySeconds + prevSeconds)}</meta>
${b.reader ? `<meta property="media:narrator">${esc(b.reader)}</meta>` : ''}
<meta property="media:active-class">-epub-media-overlay-active</meta>
<meta property="schema:accessMode">textual</meta>
<meta property="schema:accessMode">auditory</meta>
<meta property="schema:accessModeSufficient">textual</meta>
<meta property="schema:accessModeSufficient">auditory</meta>
<meta property="schema:accessibilityFeature">synchronizedAudioText</meta>
<meta property="schema:accessibilityFeature">tableOfContents</meta>
<meta property="schema:accessibilityFeature">readingOrder</meta>
<meta property="schema:accessibilityFeature">structuralNavigation</meta>
<meta property="schema:accessibilityHazard">none</meta>
<meta property="schema:accessibilitySummary">Full text with recorded narration, synchronised by sentence.${notes ? ' The notes written by AI are text only.' : ''}</meta>
</metadata>
<manifest>
<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
<item id="page" href="page.xhtml" media-type="application/xhtml+xml" media-overlay="page-overlay"/>
<item id="page-overlay" href="page.smil" media-type="application/smil+xml"/>
<item id="page-audio" href="audio/page.mp3" media-type="audio/mpeg"/>
<item id="about" href="about.xhtml" media-type="application/xhtml+xml"/>
${notes ? '<item id="notes" href="notes.xhtml" media-type="application/xhtml+xml"/>' : ''}
<item id="css" href="style.css" media-type="text/css"/>
${b.previously ? '<item id="previously" href="previously.xhtml" media-type="application/xhtml+xml" media-overlay="previously-overlay"/><item id="previously-overlay" href="previously.smil" media-type="application/smil+xml"/><item id="previously-audio" href="audio/previously.mp3" media-type="audio/mpeg"/>' : ''}
</manifest>
<spine>${b.previously ? '<itemref idref="previously"/>' : ''}<itemref idref="page"/>${notes ? '<itemref idref="notes"/>' : ''}<itemref idref="about"/></spine>
</package>`)
  return zipSync(files) as Uint8Array<ArrayBuffer>
}
