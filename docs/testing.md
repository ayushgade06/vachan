# Testing

| What | Command | Covers |
|---|---|---|
| Logic, 103 tests | `npm test` | Spelling folding, sentence splitting, word matching, pause cutting, WAV handling, book timeline, EPUB structure, consent words, recap grounding, uploads, which AI notes are kept, when a page comes back, days read in a row, the Cowork connector, claims on a club's pages, when a talk opens, names, the points of the fortnight, what to read next, pace, firsts, which addresses a reminder may go to |
| Spending limit | `npm run test:db` | Ten parallel calls cannot pass the limit; failed calls cost nothing. An agent that fails is asked once and leaves no notes. A guest is joined to an account once, without losing or doubling a row. Uses the database in `.env.test`, or `.env` |
| Browser, 38 tests | `npm run test:e2e` | Below |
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
13. A page told back two days ago is offered again on the first screen, one told back today is not, and on that day only the missed point is asked for, by the book's own line. After the retelling it answers a missing word, opens the "why", settles a hard word, and makes a plan whose calendar entry repeats daily. The test writes the retelling into the database, because no one can wait two days. It also checks the count of days read in a row.
14. The Cowork page, a link that opens the first screen in a chosen language, and the connector over HTTP.
15. A page read in another language, with Sarvam's side played by the test, and the message when it is refused.

16. Clubs (`clubs.spec.ts`), with three separate visitors: two people make one book by claiming, reading and publishing different pages. The talk about a page is closed on the server until it was read or heard, and a page cannot be "heard" faster than it plays. A stranger with the public link cannot see the invitation, the talk or who is still reading, and is refused every action. A removed member cannot return with the old link.
17. A claim older than three days can be taken by someone else.
18. The example club goes from page 1 to page 2 by itself.
19. Signing in on two browsers gives one shelf, a second browser's own page is kept when asked, signing out clears both cookies, and deleting the account removes the sign-in user.

20. A request (`waiting.spec.ts`) goes from asked to claimed to read to thanked across two browsers. A third can neither take it, remove it nor see the link.
21. A page that is not ticked never appears in the library, and nobody else can tick it. Two people with accounts reporting a page take it out; one of them reporting twice, or guests in new browsers, do not.
22. A friend reads the same page, a second listener marks a sentence, the reader settles one mark and opens the page again for another, and a listen is counted once per visitor and never for the reader.

23. A club joins the fortnight and gets two points, two members vote and move a vote, and the host sets a day to meet with questions and a calendar file (`more.spec.ts`). A member cannot do what the host can.
24. A class: two pupils join with the code. The teacher sees who finished which page and gets no link to the recording. A pupil sees no other name. A stranger and the Cowork tool see nothing. When the teacher leaves, the class ends.
25. The reading page counts one page, its pace and one first.
26. The reminder refuses every address that is not a browser's push service.
27. The scene with parts (`part.spec.ts`): the computer reads, stops at each of the reader's three lines and goes on by itself after them. The page is published and names the computer's voices. Deleting it leaves the shared recordings for the next visitor. This one uses real speech recognition and speaks one title.

The reminder was also sent for real from the evening job to Chrome on Windows: it arrived after a second, and starting the job again sent nothing. Windows itself hid the notification in the test browser, so Chrome was told to draw it.

Asking by voice was tried by hand with a computer voice, once in Hindi and once in Marathi.

Tests 16 to 26 run only against a local server, on a separate branch of the database (`.env.test`). They publish pages without a voice, straight into that database, so they cost nothing; test 1 publishes the real way. The sign-in service keeps only a hash of a code, so the test finds the code by trying all million.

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

A real printed page with a picture. NVDA, TalkBack and VoiceOver. Safari and Firefox. A real phone, and so reminders on a phone. A club, a class or a request with real people. A scene read by a person: only a computer voice has played Hamid. A whole club or request on the live site, where these tests would leave invented entries. A person reading a full page and settling its marks. Voice repair is checked by `walk.ts`, not by the browser tests.
