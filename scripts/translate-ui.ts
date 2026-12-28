// Fills lib/i18n/*.json from English with Sarvam 105B. Run after changing en.json:
//   node --env-file=.env scripts/translate-ui.ts [language codes]
// Existing translations are kept, so hand corrections survive. Delete a key to translate it again.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { LANGS, LANGUAGES } from '../lib/languages.ts'
import { ask } from '../lib/sarvam.ts'

process.env.QUIET = '1'
const en: Record<string, string> = JSON.parse(readFileSync('lib/i18n/en.json', 'utf8'))
const only = process.argv.slice(2)
const vars = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join()
const files = Object.fromEntries(LANGS.filter((l) => !only.length || only.includes(l.slice(0, 2))).map((lang) => {
  const file = `lib/i18n/${lang.slice(0, 2)}.json`
  const have: Record<string, string> = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}
  for (const k of Object.keys(have)) if (!(k in en)) delete have[k]
  return [lang, { file, have }]
}))

// Meanings that a short English string leaves open.
const NOTES: Record<string, string> = {
  'home.opening': 'shown while the page is being opened', 'desk.catching': 'shown while the app writes down the speech', 'desk.marks': 'button: look at the n places marked in red', 'desk.oneMark': 'button: look at the one place marked in red', 'desk.marksHint': 'a red mark is a place where the reading and the page differ; tap = touch', 'desk.recall': 'retell the page from memory',
  'home.streak': 'how many days, one after another, the user has read aloud', 'home.cowork': 'Sarvam Cowork is a product name; write the name in the local script',
  'example.nextDay': 'on the next day the app asks for the same page again', 'example.tomorrow': 'jump ahead in the example to the next day', 'recall.calendar': 'the days on which this page should be told from memory again', 'card.line': 'which sentence of the page is shown on the picture',
  'recall.title': 'retell the page from memory', 'mark.says': 'heading above the printed word', 'mark.heard': 'heading above the word the app heard', 'mark.keep': 'the reader insists they read it correctly', 'mark.leave': 'keep the extra word',
  'mark.repairing': 'shown while working', 'again.before': 'the recording before the fix', 'again.after': 'the recording after the fix', 'publish.working': 'shown while the talking book is being made', 'publish.recap': 'the recap is played before the next page',
  'publish.reader': 'the person who read the page aloud', 'listen.play': 'start the audio', 'listen.position': 'sentence n out of total', 'listen.seek': 'slider that moves through the audio', 'listen.skipPreviously': 'jump over the recap, straight to the main page',
  'listen.previously': 'as in "previously, in this story"', 'say.previously': 'as in "previously, in this story", in the words of the person who read it', 'listen.readOne': 'invitation: read a page aloud for someone else', 'listen.keys': 'keyboard shortcuts of one key', 'again.fixed': 'status', 'again.reread': 'status: it was read a second time',
  'notes.ai': 'AI = artificial intelligence; use the common word for it', 'notes.review': 'AI = artificial intelligence; use the common word for it', 'notes.words': 'words that are difficult to understand', 'notes.title': 'explanations about this page of the book', 'say.picture': 'spoken aloud, the description follows; a computer, not a person, wrote it',
  'ask.hint': 'AI = artificial intelligence; Sarvam is a company name', 'ask.title': 'ask questions aloud', 'ask.stop': 'hang up', 'ask.speaking': 'the helper is an AI voice',
  'recall.only': 'left out = the reader did not mention them when retelling the page', 'home.one': 'reading one sentence today keeps the habit', 'home.rested': 'days this month without reading, which are allowed', 'plan.left': 'how many evenings remain until the last day', 'plan.when': 'after = for example After dinner', 'plan.by': 'label of a date: finish the book by this day', 'plan.hour': 'label of a time field', 'plan.after': 'label: after which daily activity', 'slips.done': 'button; avoid words that show whether the speaker is a man or a woman', 'why.show': 'show the line of the book that answers the question',
  'wish.title': 'a blind listener asks other people to read a certain book aloud', 'wish.asked': 'wish = the book the listener asked for', 'wish.with': 'read it alone or for a reading club', 'turn.title': 'it is now your turn, as in a game', 'turn.lead': 'now it is your turn to read', 'ears.right': 'the listener says there is no mistake', 'ears.fine': 'button of the reader: the sentence has no mistake', 'ears.shelf': 'n sentences wait to be checked', 'library.minutes': 'length of the recording', 'club.claim': 'the user takes this page to read aloud; avoid words that show whether the speaker is a man or a woman', 'desk.endHere': 'finish the page at this point', 'mark.list': 'marks written in the margin of the page', 'error.unfinished': 'open = not settled yet',
}
async function pass() {
  const jobs = Object.entries(files).flatMap(([lang, { have }]) => {
    const todo = Object.keys(en).filter((k) => !have[k])
    return Array.from({ length: Math.ceil(todo.length / 24) }, (_, i) => ({ lang, have, keys: todo.slice(i * 24, i * 24 + 24) }))
  })
  await Promise.all(jobs.map(async ({ lang, have, keys }, i) => {
    await new Promise((r) => setTimeout(r, i * 1050)) // 60 requests a minute
    const name = LANGUAGES[lang as keyof typeof LANGUAGES].english
    const out = await ask<Record<string, string>>(
      `You translate the interface of "Vachan", an app where a person reads a printed book page aloud and it becomes a talking book for a blind listener. Translate each JSON value from English into natural, everyday ${name}, in ${name} script. Use words that a school student and a grandparent both understand. Do not use English words, except EPUB, JPEG, PNG, PDF and MB. Buttons are short commands to the user, in the polite form. "Marks" are a proofreader's marks under words that differ. Keep every placeholder such as {n} or {name} exactly. Keep the keys unchanged. Write the name Vachan in ${name} script with a long first vowel (vaachan). Reply with JSON only.\nNotes on meaning:\n${keys.filter((k) => NOTES[k]).map((k) => `${k}: ${NOTES[k]}`).join('\n')}`,
      JSON.stringify(Object.fromEntries(keys.map((k) => [k, en[k]]))), undefined, 6000).catch(() => null)
    for (const k of keys) if (typeof out?.[k] === 'string' && out[k].trim() && vars(out[k]) === vars(en[k])) have[k] = out[k].trim()
  }))
  for (const { file, have } of Object.values(files)) writeFileSync(file, JSON.stringify(Object.fromEntries(Object.keys(en).filter((k) => have[k]).map((k) => [k, have[k]])), null, 2) + '\n')
  return Object.values(files).reduce((n, { have }) => n + Object.keys(en).filter((k) => !have[k]).length, 0)
}
let left = Infinity
for (let i = 0; i < 3 && left; i++) console.log(`pass ${i + 1}: ${(left = await pass())} strings left in English`)
