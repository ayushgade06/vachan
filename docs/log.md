# Decision log

## 26 December 2026

**Built:** M1 to M10 of the plan, and the parts of M0, M11 and M12 that do not need a person. Live at https://vachan-gamma.vercel.app.

**Not built:** live transcription while speaking (F17), accounts (F19). Both were optional in the plan.

**Added later the same day, not yet deployed when this was written:** picture descriptions, and word meanings (F18).

### Changes from the plan

| Change | Why |
|---|---|
| M0 used FLEURS recordings, not the author's voice | Real voices with known text, available at once. The author's own test is still to do |
| Interface translated by Sarvam 105B, not Mayura | Mayura merged lines and mixed in English. It still translates listener notes, one at a time |
| 105B runs in JSON mode with reasoning off | With reasoning on, it could spend its whole answer on thinking and return nothing |
| Recording at 24 kHz | One rate from microphone to book |
| Cost booked before a call and removed on failure | Simpler than reserving and settling, and safe under parallel calls |
| Recordings go to the database first, then to file storage | File storage took 2 to 4 seconds per write, and the reader was waiting for it. Median reply fell from 3.3 s to 0.95 s |
| Red darkened from #D1332E to #C4281F | Contrast |
| Marathi sample is by Lakshmibai Tilak | *Shyamchi Aai* is not on Wikisource |
| Word notes use Managed Agents, and we do not call it Cowork (Cowork was added separately on 28 December) | Sarvam's documentation treats them as two things: "Agents you made in the Cowork app are not managed agents." Managed Agents is the one with an API |
| The agent is found by name | No id to configure, and no new secret |
| An agent call is booked at ₹5 | We first booked ₹2, from the token count alone. On 26 December, Sarvam's usage page showed ₹150.62 for Managed Agents with 83 web searches, against ₹40 in our log for the 20 calls the app had booked; part of the difference was development runs outside the app. Over the last 8 calls the credit balance fell by about ₹4 to ₹5 for each. Extras (word notes and helper calls) now also stop at a third of the day's limit, not half |
| Word notes are not spoken | Hearing five definitions before a page would be in the way |
| The voice helper talks to Sarvam's socket directly | Sarvam's web SDK brings 28 packages meant for desktop programs, one with a known security problem. The message format is small, and our own microphone code was already tested |
| A call is booked at ₹7, the price of its longest length | ₹3.50 for each started minute, two minutes at most. Most calls cost less |
| Icons from lucide | One small, consistent set |
| No note button on the sample book | A computer voice read it, so nobody would hear the note |

### Bugs found by testing, and their causes

- **Hidden server errors.** A Neon query runs again for every `then`. One insert ran three times and collided with itself; the browser's retry hid it. The journey test now fails on any server error.
- **Page wider than a phone.** Hidden buttons for keyboard users hung off the right edge. They now take one pixel until focused.
- **No way to stop the microphone while offline.** "Try again" replaced "Stop". Both now show.
- **First word lost under load.** The screen said "Listening" when the microphone opened, not when sound arrived. It now waits for sound.
- **Silence became a word.** Recognition invents one. Silent recordings are refused; the limit was set against 163 real recordings.
- **The voice helper hung up after 15 seconds.** The code waited for a "connected" message that does not always arrive. Any message now counts.
- **Odia marked `od`.** The standard code is `or`; a screen reader would have used the wrong voice.
- **404 after the first deploy.** The Vercel project had no framework set. It is now in `vercel.json`.

### Known problems

- Word notes can be wrong. The reader has to check them.
- Marathi gets 6.7 false marks per 100 correct words. The goal was 3.
- Older spellings in the Telugu, Malayalam and Punjabi samples get many marks.
- The kind of mark is often wrong: a changed word may be called a scanning mistake.

## 27 December 2026

**First-time reader.** A college friend of the author read the Marathi sample page aloud, on the live site, in one recorded take. The page was opened for them. They read all six sentences and got 14 marks. They stopped at the first mark without settling it.

| Marks | What they were |
|---|---|
| 4 | Old or second spellings of the word they said: म्हणायाचे, करायाचें, आग्रहहि, and या heard as ह्या |
| 10 | Slips, words heard wrongly, or one place name that was split in two and refused as "not this page" |

| Change | Why |
|---|---|
| Five Marathi spelling rules in `lib/text.ts` | The same reading, replayed, now gets 10 marks instead of 14. The accuracy tables did not change, but their sentences are modern, so they test only that no slip is hidden |
| रोगांवर and रोगावर stay different | The dot is old spelling in गांव, but means "many" here. The rule covers only a few words |
| While reading, the first red mark changes the line under the page to "Keep reading. You can fix the red marks after you stop." | It still said only "Listening" when a word turned red |
| After stopping, the line says some words differ from the page and to tap a red mark | It gave only the number of sentences read |
| The button says "Check 3 red marks", not "3 to settle" | "Settle" did not say what the button opens |

Ten marks on six sentences is still a lot. The three changes in wording were made before the recording. The new lines were translated by Sarvam 105B, like the rest of the interface, and no speaker of the languages has reviewed them.

**Later the same day.**

| Change | Why |
|---|---|
| An example that needs no microphone (`/example`) | Many people who open the link cannot or will not read aloud there and then. They saw a promise, not the product |
| Pages come back after about 1, 3 and 9 days (`lib/due.ts`) | The track asks for books read *and remembered*. One retelling, right after reading, helps less than several with growing gaps. The gap is worked out from two dates we already stored, so the database did not change |
| A missed point shows the book's own line | "You missed this" gives nothing to remember it by |
| Three more pages of *Idgah*, five in all, and a question above the first page | One page is a trial. A story gives a reason to read the next. Three printing mistakes in the Wikisource text were corrected; they are listed in `lib/samples.json` |
| A share button after publishing, and a picture for shared links | The link is meant to be sent to someone |
| The app stays at ten languages | Sarvam hears 23, but speaks 11. In the others the listener would get no spoken title or notices, and we could not check the marks |

The new lines on screen were translated by Sarvam 105B. The app's name came out misspelled in eight languages and was corrected by hand.

## 28 December 2026

| Change | Why |
|---|---|
| Each sentence keeps its own part of the photo (`lib/intake.ts`) | A mark shows the printed line it came from. The scan gives one box per paragraph, and the line was worked out from the sentences still on the page. After "Stop the page here", the picture showed lines from much further down. Checked on a scanned page of *Idgah* with four sentences: all four pictures were wrong before and hold the right line now |

Pages photographed before today keep the old boxes. Sample pages have no photo, so they were never affected.

**Later the same day.** We read the public code of about twenty projects with high scores on the leaderboard.

| Change | Why |
|---|---|
| A connector for Sarvam Cowork (`lib/connector.ts`) | A resolution needs someone who asks every day, and the app sends no reminders. An agent in Cowork can run on a schedule. Four other entries connect Cowork in the same way, which showed that it works |
| The connector is written by hand, without the MCP library | Three tools need four kinds of message |
| Readings sent to the connector stop at 2,000 characters | Matching time grows with page × reading. The slowest text of that length took under a second |
| Days read in a row, on the shelf | Counted from recordings already stored, so the database did not change |
| `/?in=mr-IN` opens the first screen in that language | The agent's link should open the book it talked about |
| The README says where to look for each judging question | It was all there, but spread out |
| The example has a "Skip to tomorrow" step | Asking again on later days is half of the idea, and nobody could see it without waiting a day. Both retellings are spoken by a computer voice and judged by the same code as in the app |
| "Put the days in my calendar" after a retelling (`lib/calendar.ts`) | A plain calendar file with three evenings. No sign-in, and nothing is stored |
| A listener can read the page in another language | Mayura's casual style, which we use for voice notes, put English words into a Marathi page: "काय pleasant morning आहे". Books use its formal style, which did not |
| A picture of one line to share, after publishing | Drawn in the browser and uploaded nowhere |
| The app can be installed on a phone | A manifest and icons. It still needs a connection |

These were seen in other projects and written again for a reading app. Quizzes and reading clubs were left out: the retelling already asks about the page, and a club would need accounts.

**The connector in Cowork.** Added on 28 December to the author's own Cowork. The form said "Couldn't save the MCP server", but it was saved and active within minutes. In a chat, the agent first said Vachan was not connected; after "Use" was pressed it called two tools and named the Marathi page of the day correctly. Scheduled tasks have not been tried.

**Clubs, the same afternoon.** This reverses "reading clubs were left out" above.

| Change | Why |
|---|---|
| Reading clubs that make one talking book (`lib/clubs.ts`) | A promise to three friends is harder to drop than a promise to yourself, and a book is too long for one reader. A club needs no account: the cookie is enough |
| Signing in is optional, by email code, without passwords or Google | It only carries your shelf to another device. Neon's shared Google keys are meant for trying things out, not for real users |
| The talk about a page opens after you finish it, and other retellings after your own | Knowing the end, or someone else's words, spoils both the story and the remembering |
| No whole-book EPUB for clubs | `lib/epub.ts` writes one page. Each page still has its own file |
| Pages in a club do not open with the last reader's recap | The next reader may finish first, and a finished page is not made again |
| The example club is read by five computer voices and says so | An empty club shows nothing, and invented members would be a lie |

**Someone is waiting, later that afternoon.**

| Change | Why |
|---|---|
| Listeners can ask for a page (`/requests`) | The app says someone is waiting for your page. Now that can be true |
| A library that is empty unless readers fill it (`/library`) | A private link reaches one person. Off by default, because the reader's voice is in it |
| Two reports hide a request, a library entry or a comment, but never break a link | One angry visitor should not be able to remove a page, and two should not be able to silence it |
| "Your turn" shows no score | Comparing two readers' mistakes would stop the slower one |
| A listener's mark opens the page again for one sentence | A mark nobody can act on is only a complaint |

**Remember it, the same afternoon.**

| Change | Why |
|---|---|
| A returning page asks only for what was left out, by the book's own line | Before, it showed the old answers first, so there was nothing to remember |
| A retelling of the missed points does not replace the recording | Listeners hear the recap before the next page, and half a recap makes no sense to them |
| Practice comes after the retelling, never before it | A missing word shown first would give the page away |
| The "why" is answered aloud to nobody | Grading a spoken opinion would be a guess, and the book's line is a better answer |
| Two rest days a month in the count of days | One missed evening should not end a habit. The screen never says that something was lost |
| "I read" became "My reading time" | In Hindi and Marathi the first is different for a man and a woman |

**Read more, the last wave of the afternoon.**

| Change | Why |
|---|---|
| A scene with parts: Hamid and the tongs from *Idgah* | Copied from two proofread pages of Wikisource, and a script checked it against them letter by letter. One closing quotation mark that the source lacks was added |
| A fortnight for clubs, without a table of people | A shared date helps people start. A ranking of readers makes slow ones stop |
| At most three pages a day count | Otherwise the way to win is to rush |
| Advice on the next page is private | "You had many mistakes" is nobody else's business |
| Voting appears from two members | With one member it is only a second list of the same pages |
| A class shows the teacher less than a club shows a member | Children's recordings are nobody's to hand round. No scores either |
| The reminder says "about 8" and "up to an hour late" | That is what the free plan promises |
| The word "fixed" became "repaired" in the rules | The translation had made it "decided" |

**A security review before the last deploy** read all the new code and found nine things. All were fixed. The three that mattered: a pupil became the teacher when the teacher left, one visitor could hide any library page by reporting it from two browsers, and a removed member could come back in a new browser.

## 29 December 2026

The last day: no new features. The live site was opened as a stranger would open it, on a laptop and on a phone, and the example was played to its end on both.

| Change | Why |
|---|---|
| "How accurate is it?" is also at the bottom of the first screen | The header hides it on a phone, and nothing else led there. Someone on a phone could not find the numbers, or the mistakes the app misses |
