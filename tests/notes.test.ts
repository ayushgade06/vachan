import assert from 'node:assert/strict'
import { test } from 'node:test'
import { unzipSync } from 'fflate'
import { buildEpub, type Book } from '../lib/epub.ts'
import { groundedNotes, keptNotes, pictureText } from '../lib/notes.ts'
import { wordAgent } from '../lib/word-agent.ts'

const PAGE = 'गाँव से तीन कोस का रास्ता है। बैलों को सानी-पानी दे दो।'
const kos = 'https://hi.wikipedia.org/wiki/%E0%A4%95%E0%A5%8B%E0%A4%B8'

test('a note is kept only if its words are whole words on the page', () => {
  const words = ['कोस', 'सानी-पानी', 'गाँ', 'हाथी', 'कोस।', ''].map((word) => ({ word, meaning: 'अर्थ', source: null }))
  assert.deepEqual(groundedNotes({ notes: words }, PAGE, []).map((n) => n.word), ['कोस', 'सानी-पानी'], 'parts of words, other words, repeats and blanks are dropped')
  for (const bad of [null, 'x', {}, { notes: 'x' }, { notes: [null, 4, { word: 'कोस' }] }]) assert.deepEqual(groundedNotes(bad, PAGE, []), [])
})
test('a source is kept only if the search returned it, and only from the two reference sites', () => {
  const source = (url: string, found: string[]) => groundedNotes({ notes: [{ word: 'कोस', meaning: 'm', source: url }] }, PAGE, found)[0].source
  assert.equal(source(kos, [kos]), kos)
  assert.equal(source(decodeURI(kos), [kos]), kos, 'written out in letters')
  assert.equal(source(kos, []), null, 'invented')
  for (const url of ['https://wikipedia.org.evil.example/x', 'https://notwikipedia.org/x', 'http://hi.wikipedia.org/x', 'javascript:alert(1)//wikipedia.org']) assert.equal(source(url, [url]), null, url)
})
test('the browser can correct or drop a note but cannot add one', () => {
  const stored = [{ word: 'कोस', meaning: 'm', source: kos }, { word: 'हाथी', meaning: 'm', source: null }]
  assert.deepEqual(keptNotes([{ word: 'कोस', meaning: '  दूरी की\nमाप ', source: 'https://evil.example' }, { word: 'नया', meaning: 'x' }, { word: 'हाथी', meaning: 'x' }], stored, PAGE), [{ word: 'कोस', meaning: 'दूरी की माप', source: kos }])
  assert.deepEqual(keptNotes([{ word: 'कोस', meaning: ' ' }], stored, PAGE), [])
  assert.deepEqual(keptNotes(undefined, stored, PAGE), [])
})
test('a picture is described only when the model says plainly that there is one', () => {
  assert.equal(pictureText({ picture: true, description: ' एक  पेड़ ' }), 'एक पेड़')
  for (const no of [null, {}, { picture: false, description: 'एक पेड़' }, { picture: 'true', description: 'x' }, { picture: true, description: 5 }]) assert.equal(pictureText(no), '')
})
test('the word agent can search two sites and do nothing else', () => {
  const { web_search, ...others } = wordAgent.settings.builtin_tools
  assert.deepEqual(web_search, { allowed_domains: ['wikipedia.org', 'wiktionary.org'] })
  assert.ok(Object.values(others).every((on) => on === false))
})
test('the EPUB has a labelled notes chapter only when there are notes', () => {
  const book: Book = {
    id: 'x', title: 'T', bookTitle: '', author: '', language: 'hi', reader: '', sourceUrl: null, rights: '', synthetic: false, modified: new Date(0), timeline: [], audio: new Uint8Array(8), seconds: 1, previously: null,
    labels: { notes: 'Notes', picture: 'Picture', words: 'Words', ai: 'By AI', previously: '', about: '', contents: '', readBy: '', source: 'Source', rights: '', repairs: '', noRepairs: '' },
  }
  const files = (b: Book) => Object.fromEntries(Object.entries(unzipSync(buildEpub(b))).map(([k, v]) => [k, new TextDecoder().decode(v)]))
  const without = files(book), all = files({ ...book, picture: 'A <tree>', words: [{ word: 'कोस', meaning: '"m"', source: kos }] })
  assert.ok(!('EPUB/notes.xhtml' in without) && !without['EPUB/package.opf'].includes('notes') && !without['EPUB/nav.xhtml'].includes('notes'))
  assert.ok(all['EPUB/notes.xhtml'].includes('By AI') && all['EPUB/notes.xhtml'].includes('A &lt;tree&gt;') && all['EPUB/notes.xhtml'].includes(`href="${kos}"`))
  assert.ok(all['EPUB/package.opf'].includes('idref="notes"') && all['EPUB/nav.xhtml'].includes('notes.xhtml'))
})
