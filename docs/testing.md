# Testing

| What | Command | Covers |
|---|---|---|
| Logic, 53 tests | `npm test` | Spelling folding, sentence splitting, word matching, pause cutting, WAV handling, book timeline, EPUB structure, consent words, recap grounding, uploads |
| Spending limit | `npm run test:db` | Ten parallel calls cannot pass the limit; failed calls cost nothing. Uses the real database |
| Browser, 18 tests | `npm run test:e2e` | Below |
| Accuracy | `npm run accuracy` | Real recordings. Answers are cached in `.data`, so repeats are free |
| Ten languages | `node --env-file=.env scripts/walk.ts <site> hi1,mr1,… --repair --recap` | A page in each language from reading to talking book, voice repair included |
| EPUB | [EPUBCheck](https://github.com/w3c/epubcheck) 5.3.0 | Two sample books and a Marathi one: no errors or warnings |

Browser tests use Playwright. The app's own microphone code runs unchanged; only the sound comes from a file (`tests/e2e/voice.ts`). They make real Sarvam calls, a few rupees per run. Add `BASE_URL=https://…` to test a deployed site.

1. The whole journey: a skipped and a changed word are found, publishing is refused while marks are open, one sentence is read again, the page is published, a silent note is refused, a Marathi note reaches the Hindi reader translated, and deleting the page ends its link. No server or console errors allowed.
2. The listener page by keyboard alone.
3. Page two opens with the recap of page one.
4. A blocked and a missing microphone.
5. A lost connection: words are kept, sent later, and counted once. Stop always stays available.
6. A photo becomes text that can be corrected.
7. Another person cannot open, change, publish or delete your page.
8. Wrong uploads and cross-site requests are refused.
9. The first screen in ten languages, at 1440 and 360 pixels (ten tests).

axe checks for WCAG 2.2 A and AA problems on every screen those journeys open. Sideways scrolling is checked at six widths with marks showing.

## Not tested

NVDA, TalkBack and VoiceOver. Safari and Firefox. A real phone. A person reading a full page. Voice repair is checked by `walk.ts`, not by the browser tests.
