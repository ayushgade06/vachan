# Architecture

One Next.js app on Vercel (Singapore), one Postgres database (Neon, Singapore) and one private file store (Vercel Blob, Singapore). There is no queue, state library, component library or ORM.

```mermaid
flowchart LR
  P[Photo or text] -->|Document AI| T[Sentences]
  M[Microphone] -->|cut at pauses| S[Saaras: words with times]
  T --> A[Aligner]
  S --> A
  A -->|only where they differ| V[Prism: whose mistake?]
  V --> D[Marks on the page]
  D -->|read again, or cloned voice with consent| D
  D --> B[Book builder]
  B --> L[Listener page]
  B --> E[EPUB 3 with synchronised audio]
```

## The reading loop

1. `public/recorder.js` hands over 20 ms frames of microphone sound. `lib/cutter.ts` cuts them at pauses of 0.45 s, or at the quietest moment before 20 s.
2. Each stretch is posted to `/api/pages/:id/segments` with an id made in the browser. If the connection drops, the browser keeps the stretch and sends it again under the same id. The server answers a repeated id with its first result, so nothing is counted twice.
3. The server saves the recording and transcribes it at the same time. File storage takes over two seconds to write to, so the recording goes into the database first and moves to storage after the reader has the answer (`keepRecording` in `lib/files.ts`). It is kept even if transcription fails.
4. `lib/align.ts` matches the heard words to the page, starting at the reader's place. It handles restarts, repeats, jumps and joined or split words. Spelling variants that sound the same are folded together in `lib/text.ts`.
5. Where page and voice still differ, `lib/verdict.ts` asks Prism which side is likely wrong. The result is a mark. The page text never changes unless the reader chooses it.

## Repair

A copied voice needs consent every time it is made: the reader says a sentence of permission and three random words within ten minutes, and `lib/consent.ts` checks them on the server. The repaired sentence is transcribed again and used only if it says exactly what the page says (`lib/repair.ts`). The copy is deleted when the page is published, when the reader asks, or after 24 hours.

## The book

`lib/book.ts` cuts each sentence from the original recordings by word times, evens out loudness, joins them with short pauses and encodes a 64 kbit/s MP3 with ffmpeg. `lib/epub.ts` writes an EPUB 3 with one SMIL entry per sentence, so a reading app can highlight along with the voice. Repaired sentences are labelled on the listener page, in the spoken notice and inside the book.

## Notes for the listener

Two things a listener cannot do alone: see a picture, and look up a word. Both notes are written by AI, and `lib/notes.ts` holds the rules for them.

- **Picture.** When Document AI has read a photo, Gemma 4 on Token Factory is asked once whether the page has a picture. No picture, no note. PDF files are skipped, because the model takes only images.
- **Hard words.** After the first stretch of reading, an agent on Sarvam Managed Agents gets the page text. It can search Wikipedia and Wiktionary and has no other tool. Our code then keeps a note only if its words stand on the page, whole and in order, and keeps a source only if the agent's own search returned that address. This shows that the word and the source are real, not that the meaning is right.

Both run after the reader has the answer (`after` in Next.js), so reading does not wait. The agent gets 75 seconds. If it is slow or fails, the page is published without word notes. Word notes also stop once a third of a day's spending limit is used, so that the rest is left for reading.

The reader can correct or remove each note on the publish screen. The server accepts word notes only if it stored them itself: the browser can change a meaning, but cannot add a word or a source. The picture is spoken by Bulbul before the page starts. Word notes are text, on the listener page and in a chapter of the EPUB.

**Asking out loud.** On the listener page, a button opens a spoken conversation with an agent on Sarvam Voice Agents. Our server asks Sarvam for a signed address, so the key stays on the server, and books the full price of two minutes. The browser then sends the microphone to Sarvam and plays the reply (`components/call.ts`). The agent gets the page text and is told to answer from nothing else. The microphone is asked for first, so a refusal costs nothing. "Listening" and "speaking" are shown but not announced: a screen reader would talk over the helper and into the microphone.

The word-notes agent is code: `lib/word-agent.ts` holds its instructions and settings, and `npm run agent` creates or updates it. The app finds it by name, so there is no id to configure.

## The connector for Cowork

An agent in Sarvam Cowork can call Vachan. `app/api/mcp/route.ts` speaks MCP over HTTP, and `lib/connector.ts` holds the five tools. They reuse the app's own parts: the sample books, the aligner, and published pages. The tools only read, run no model and keep no session, so they need no sign-in. `open_page` takes the id out of a listening link and never opens the address itself. `club_status` does the same with a club's link, drops the invitation in it, names no member, and refuses a class. `pages_wanted` lists what the public page of requests lists.

## People and clubs

**Who you are is still one signed cookie.** Every check of "is this yours?" compares that id, and nothing else. Signing in only decides which id the cookie holds. `people` ties an id to a user at Neon's Managed Better Auth, which sends the six-digit code and checks it (`lib/auth.ts`, `app/api/account/route.ts`). When a browser with pages of its own signs in to an existing account, it is asked, and then `merge` in `lib/people.ts` moves every row to the account in one transaction. A reader who already has an account can never be merged into another.

**A club has two secrets.** `public_id` opens the shelf and the book. `invite` lets someone join. So a club can be shown to strangers without letting them in. A removed member keeps a row that says so, and the invitation changes, because a new browser would look like a new person.

**The state of a page is worked out, not stored** (`stateOf` in `lib/clubs.ts`): finished if it is published, free if nobody claimed it or the claim is three days old, else kept or being read. Taking a page is one `update` with the rule in its `where`, so two people cannot both get it. Reading a claimed page is the ordinary reading flow. The claim is checked when the page is made (`lib/places.ts`).

**The talk about a page** is refused by the server until this member published the page or heard it to the end. "Heard" is accepted only when half of the page's length has passed since the start, because the player's top speed is 2. Someone patient can still wait instead of listening.

**One book** (`components/ClubBook.tsx`) hands the ordinary player one page after another. The same audio element goes on, because phones refuse to start a new one without a tap.

**Coming back** (`lib/due.ts`). The wait doubles from the day of reading: 1, 3, 9 and about 27 days, then no more. Under half remembered means tomorrow. The rule needs two dates and the last result, so nothing is scheduled. `tellings` keeps which points were remembered each time, not what was said. `slips` keeps a word that was wrong and then read right. `lib/gaps.ts` and `lib/streak.ts` are plain functions over data that was already there, and the plan is one JSON value on the reader.

**Requests** (`lib/requests.ts`) use the same three-day rule as club pages. Taking a request for a club also adds the page to the end of the club's book. **The library** (`lib/library.ts`) is one query, and the only place that lists pages: it takes what a reader has ticked and nobody has had hidden. Two reports by different people who have signed in hide an entry until the site's owner looks: a new browser costs nothing, so guests' reports are kept but do not count. The page's own link goes on working, so two strangers cannot take someone's page away from its listener.

**Fixing a published page.** `reopen` sets the page back to reading. The publication stays, so the link plays the old recording until the page is published again under the same address. That also closes every listener's mark, because the marks were about the old recording.

**A scene with parts** (`lib/parts.json`, `components/Scene.tsx`). A sentence can have a `speaker` and a `given` recording. Such a sentence counts as read, the server refuses a new recording for it, and the book uses the given one. The computer's lines were made once by `scripts/make-part.ts` and are shared by every visitor, so they belong to no page and are not deleted with one. The reader's lines go through the same route as reading a sentence again.

**The fortnight** (`lib/contest.ts`) is worked out on each visit from pages and retellings. Nothing is stored except that a club joined, so points cannot drift from what was read. **What to read next** (`lib/next.ts`) compares the length of sentences and words; the advice uses the share of words the reader had to fix on their own last page. **Your reading** (`lib/me.ts`) needs no table of its own either.

**A class** is a club with `classroom` set. `clubView` is the one place that decides what a visitor gets: a stranger gets no pages, a pupil only their own name, the teacher names and finished pages but no link to a recording. When the teacher leaves, the class ends, so that no pupil inherits what the teacher saw. The talk, the vote, the library, the fortnight and the club's book are refused on the server.

**The reminder** (`lib/push.ts`, `public/sw.js`). The job marks the day first and sends afterwards, so a job that starts twice sends once. The server posts only to the push services of Chrome, Firefox, Safari and Edge, because an open address would let a visitor make our server call anything. A browser that no longer wants reminders is forgotten. On Vercel's free plan a daily job starts at any minute of its hour.

## Data

`lib/schema.sql` is the whole schema: `pages`, `sentences`, `segments` (recordings and their words), `takes` (each version of a sentence), `mismatches` (marks), `recaps`, `voices`, `publications`, `notes`, `usage`, and for clubs `people`, `clubs`, `members`, `club_pages`, `heard`, `comments`, `reports`, for readers and listeners `requests` and `ears`, and for remembering `tellings` and `slips`, for a club's vote `votes`, and for the reminder `pushes`.

## Safety

- The Sarvam key exists only on the server.
- Readers are anonymous unless they sign in. A signed, HTTP-only cookie holds a random id. Every page, sentence, mark and note is checked against it.
- Files are private. Each is served by a route that checks who is asking.
- Uploads are recognised by their bytes, not their names, and limited in size.
- Pages run under a content security policy with a fresh nonce. Requests from other sites are refused.
- Spending is limited per reader and per day in the database, under a lock, so parallel requests cannot pass the limit together.
- Sign-in codes and requests for pages are also limited per network and, for codes, per email address (`lib/often.ts`). Only a keyed hash of either is stored, for seven days at most.
- A page marked "a second listener has checked it" may have been checked by its own reader in another browser. We cannot tell.
