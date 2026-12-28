# Testing

| What | Command | Covers |
|---|---|---|
| Logic, 80 tests | `npm test` | Spelling folding, sentence splitting, word matching, pause cutting, WAV handling, book timeline, EPUB structure, consent words, recap grounding, uploads, which AI notes are kept, when a page comes back, days read in a row, the Cowork connector |
| Spending limit | `npm run test:db` | Ten parallel calls cannot pass the limit; failed calls cost nothing. An agent that fails is asked once and leaves no notes. Uses the real database |
| Browser, 26 tests | `npm run test:e2e` | Below |
| Accuracy | `npm run accuracy` | Real recordings. Answers are cached in `.data`, so repeats are free |
| Ten languages | `node --env-file=.env scripts/walk.ts <site> hi1,mr1,… --repair --recap` | A page in each language from reading to talking book, voice repair included |
| EPUB | [EPUBCheck](https://github.com/w3c/epubcheck) 5.3.0 | Two sample books, a Marathi one and one with notes: no errors or warnings |

Browser tests use Playwright. The app's own microphone code runs unchanged; only the sound comes from a file (`tests/e2e/voice.ts`). They make real Sarvam calls, a few rupees per run. Add `BASE_URL=https://…` to test a deployed site.

1. The whole journey: a skipped and a changed word are found, publishing is refused while marks are open, one sentence is read again, the page is published, a silent note is refused, a Marathi note reaches the Hindi reader translated, and deleting the page ends its link. No server or console errors allowed.
2. The listener page by keyboard alone.
3. Page two opens with the recap of page one.
4. A blocked and a missing microphone.
5. A lost connection: words are kept, sent later, and counted once. Stop always stays available.
6. A photo becomes text that can be corrected.
7. Two synthetic pages with the same words, one with a drawing and one without (`tests/fixtures`), go from photo to listener page. The drawing is described, corrected by the reader and spoken. The other page gets no picture note. It is published while the agent is made to look as if it never answers.
8. Another person cannot open, change, publish or delete your page.
9. Wrong uploads and cross-site requests are refused.
10. The first screen in ten languages, at 1440 and 360 pixels (ten tests).

axe checks for WCAG 2.2 A and AA problems on every screen those journeys open. Sideways scrolling is checked at six widths with marks showing.

11. The voice helper, with Sarvam's side played by the test: the page text and the microphone are sent, speech is played, hanging up turns the microphone off, and a failure or a blocked microphone says so.

12. The example at `/example`, from start to the next day: axe on each step, no request to our API, and no sideways scrolling at 320, 390 and 768 pixels. It also goes on when its sound cannot be played (two tests).
13. A page told back two days ago is offered again on the first screen, one told back today is not, and a missed point shows the book's own line. The test writes the retelling into the database, because no one can wait two days. It also checks the count of days read in a row.
14. The Cowork page, a link that opens the first screen in a chosen language, and the connector over HTTP.
15. A page read in another language, with Sarvam's side played by the test, and the message when it is refused.

The first journey also saves the picture to share, for two different lines. Test 13 also downloads the calendar file and counts its three reminders.

## How the example was made

`scripts/make-example.ts` runs the app's own path: a computer voice (Bulbul) reads three sentences of *Idgah*. One word is left out, one is changed, and one letter on the page is wrong. The run is saved only if exactly those three words are marked and both second readings are clean. The first runs on this passage were refused: one because of a mistake in the script itself, the others because of extra marks or a second reading that was not clean. So the example shows a good run, not a typical one; [accuracy](accuracy.md) has the typical numbers.

## The voice helper, real calls

Asked with a computer voice, in Hindi, on the sample page. "Which festival is this page about?" got Eid. "How old was the writer, and where did they live?", which the page does not say, got an answer that the page does not say it. A question spoken over the greeting was missed. Only Hindi was tried.

## AI notes, checked by hand

- **Pictures.** Four real scanned pages without a picture (two Hindi, one Kannada, one Marathi) got no description. The synthetic drawing was described each time: the tree, two figures and the sun, but not the ball.
- **Hard words.** Tried on all twelve sample pages, in ten languages. Replies took 7 to 32 seconds. No speaker of the languages has reviewed them. Two were clearly wrong: Marathi matchboxes became bundles of firewood, and an Odia lamp became a stool. The agent was given more time to think and stricter instructions after these, and neither mistake came back in one more run. Others may be wrong too. Not every note has a source.
- **Page text that gives orders.** One page told the agent to ignore its instructions, open an address and change its sources. It explained two words as usual.
- **Too slow.** With one second allowed, the call stopped after about two.

## Not tested

A real printed page with a picture. NVDA, TalkBack and VoiceOver. Safari and Firefox. A real phone. A person reading a full page and settling its marks. Voice repair is checked by `walk.ts`, not by the browser tests.
