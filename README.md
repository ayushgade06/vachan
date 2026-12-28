# वाचन · Vachan

**Read ten minutes aloud. Someone who can't see gets the page.**

**[Open the app](https://vachan-gamma.vercel.app)** · **[Watch the demo video](https://youtu.be/mKrmXc0OFkk)** · [Watch an example in the app](https://vachan-gamma.vercel.app/example) · [Hear a finished page](https://vachan-gamma.vercel.app/listen/sample-idgah-hindi)

![A story is read aloud. Three words turn red: one left out, one changed, one printed wrongly. Each is settled, then the page is retold from memory.](docs/screenshots/example.webp)

*The example in the app. A computer voice reads; the marks are real answers from the app, saved earlier.*

Built for the Sarvam Year-End Hackathon 2026. Track: **Read More Books**.

## Judge it in 60 seconds

No microphone and no account.

1. Open the [example](https://vachan-gamma.vercel.app/example) and press **Start**. A computer voice reads three sentences of *Idgah*. It leaves out **पूरे** ("whole") in the first line and says सुंदर for **सुहावना** in the second. The page has one wrong letter, अजी**व**.
2. Three words turn red. Settle them. The story is told back, and you see what was remembered.
3. On the last step, open the [example club](https://vachan-gamma.vercel.app/club/example-club-idgah) and press **Listen to the book**. Five computer voices read five pages, and the book goes from one to the next by itself.
4. Close your eyes. That is how its listener gets it.

**With a microphone:** open the [app](https://vachan-gamma.vercel.app), choose हिन्दी, press **Read this aloud**, then **Start reading**. Read the first line without the word **पूरे**: रमजान के ~~पूरे~~ तीस रोजों के बाद आज ईद आयी है। Press **Stop**. The word you left out is marked.

**The fun one:** under the Hindi page, press **Read a scene with a part: you are हामिद**. A computer voice plays Hamid's grandmother and stops at your line. Your lines are checked like any page, and the finished page says which voices are computers.

## The five judging questions, and where to look

| Question | Where to look |
|---|---|
| Does it work? | The [example](https://vachan-gamma.vercel.app/example) in a minute, a [finished page](https://vachan-gamma.vercel.app/listen/sample-idgah-hindi), and [what is tested](docs/testing.md) |
| Sarvam depth | [Which Sarvam product does what](#which-sarvam-product-does-what), with the file for each. Without Saaras and Prism there is no app |
| Usefulness | [The problem](#the-problem). You read, you say it back after 1, 3 and 9 days, and someone who can't see gets the page |
| Originality | [What is new here](#what-is-new-here): the page and the voice check each other |
| Polish | Eleven interface languages, keyboard use and automated accessibility checks on every main screen, [measured accuracy](docs/accuracy.md) and an honest list of [limits](#limits) |

## The problem

Reading resolutions fail because nobody is waiting for you to read. Meanwhile, people who are blind or have low vision wait for books, above all in Indian languages. Volunteers do read books aloud for them, but a recording has to be checked against the page, and a scan of the page has errors of its own.

## What Vachan does

1. **Read.** Open a sample page, photograph your own, or paste text. Read it aloud. Words take ink as you say them.
2. **Check.** The page and your voice check each other. Vachan marks a word you skipped, a word you said differently, and a word the *scan* got wrong.
3. **Fix.** Read that sentence again, or let a copy of your own voice say it. The copy needs your spoken permission, every sentence it speaks is labelled, and it is deleted when you publish.
4. **Say it back.** The page is hidden and you retell it from memory. You see what you remembered, and the book's own line for what you missed. The page comes back about 1, 3 and 9 days later and once more after about a month. On those days it asks only for what you left out last time. If you remembered less than half, it comes back the next day. Your retelling opens the next page for the listener. Your shelf counts the days you read in a row.
5. **Give it away.** Out comes a talking book: a link that works by ear and keyboard alone, and an EPUB 3 file with the voice synchronised to the text.

## Read a book with a club

Two to fifteen people take a page each, read it aloud, and the club gets one talking book that moves from reader to reader by itself. You join by a link. A page you choose is yours for three days, then it is free again. A page nobody has read yet is named when the book reaches it.

Members vote on the next page. Beside each is its length and one line of why, and your own last page decides whether you are pointed to an easier or a harder one. Only you see that advice. The host can set a day to meet: everyone gets a calendar file and up to three questions taken from pages already read.

**The [New Year reading fortnight](https://vachan-gamma.vercel.app/fortnight)** runs from 28 December to 10 January. A club that joins gets a point for each finished page and one for each page told back, for at most three pages a day per member. There is a table of clubs and none of people. No prizes.

**A class** is a club with a code to write on the board. The teacher sees who finished which page, and nothing else. Pupils do not see each other's names, there is no talk, and the class is never listed. The screen asks for no real names of children, and for a parent's permission under 18.

Every page has a place to talk about it. It opens only after you have read or heard that page, and the server checks this, so nobody spoils the story. You see how the others retold a page after you have told it yourself. A club shows pages finished and minutes read. It never shows one member's mistakes, accuracy or speed to another.

## Someone is waiting

- **[Books that need a reader](https://vachan-gamma.vercel.app/requests).** A listener asks for a page by typing, or says it and checks what was understood. A reader takes it, alone or for a club. When it is published, the listener gets the link and can send a spoken thank-you.
- **[Library](https://vachan-gamma.vercel.app/library).** Only pages whose readers ticked "Anyone may find this page". A club's book appears when the host and every reader agree. Computer voices are labelled.
- **Your turn.** After publishing you can send a friend a link to the same text. You both see only that you have both read it.
- **A second pair of ears.** Anyone with the link can mark a sentence that sounds wrong, or say that all of it is right. The reader hears that sentence and reads it again, while the old link goes on working.
- **What you gave.** Your shelf counts pages, minutes and times heard. A listen is counted once per visitor per day, and what a visitor heard is written only in their own cookie.

## Remember it

After each retelling, never before it, the same screen gives you a little practice. None of it is scored.

- **Two missing words**, from two lines of the page. No model makes them, so they cost nothing and are never wrong.
- **One "why".** Answer it aloud, then see the line of the book that answers it. Sarvam 105B writes the question once, and it is kept only if its answer is really on the page.
- **Your own hard words.** A word you had to read again comes back with the page on a later day. Hear yourself saying it right, say it once more, done.
- **A talk about the page** with the same voice helper that listeners have.
- **A plan.** "Finish Idgah by 31 January. After dinner, 8:30." It stands above your pages, counts the evenings left and goes into your calendar as a daily entry.
- **[Your reading](https://vachan-gamma.vercel.app/me).** Pages, minutes, days, points remembered and words corrected, six firsts, and a picture of your year. Correct words a minute are shown only beside your own past, with a note that it is not a grade. Nobody else sees any of it.
- **One evening reminder**, if you turn it on: a notification at about 8 PM in India, only on days without reading, with an off switch.
- **A kinder count of days.** Two days a month without reading are bridged by themselves. One sentence is enough for a day.

The gaps double because that is a simple rule. We do not claim they are the best possible.

The Hindi sample goes on for five pages of Premchand's *Idgah*, so there is a next page to want.

If the photo has a picture, a computer describes it for the listener. An agent also explains up to five hard words on the page. You can correct or remove both before you publish, and both are marked as written by AI. The listener can ask about the page out loud, and an AI voice answers from that page only.

## What is new here

**Two witnesses.** Text-to-speech would read a scanning mistake aloud. A plain recording would keep a slip of the tongue. Vachan compares the two and asks which one is likely wrong. The page text never changes unless the reader says so.

**The reader's own voice, with consent.** Before a voice is copied, the reader says a sentence of permission and three random words, checked on the server. The repaired sentence is transcribed again and used only if it says exactly what the page says.

**A listener at the end.** The listener page is built for ears first: spoken title and notices, sentence-by-sentence movement, speed, keyboard shortcuts that can be turned off, and voice notes back to the reader, translated if needed. A listener who does not know the book's language can read the page in ten others.

## Left out on purpose

There is no ranking of single readers, no XP, leagues or coins, no paid pledges, no public speed scores, no private messages, no live audio rooms or phone calls, no AI remarks about a reader and no grading of children: research links them to cheating, quitting or harm, or they need paid services.

## Which Sarvam product does what

| Product | What it does here | File |
|---|---|---|
| Document AI | Turns a photographed page into text | [app/api/pages/route.ts](app/api/pages/route.ts), [lib/intake.ts](lib/intake.ts) |
| Saaras v4 | Hears each word, with its time, exactly as spoken | [app/api/pages/[id]/segments/route.ts](app/api/pages/%5Bid%5D/segments/route.ts) |
| Sarvam Prism | Judges whose mistake it is, and what the recap covered | [lib/verdict.ts](lib/verdict.ts) |
| Sarvam 105B | Suggests the title and key points, each backed by a quote found on the page | [lib/insights.ts](lib/insights.ts) |
| Content Studio (voice cloning) | Repairs a sentence in the reader's voice | [lib/repair.ts](lib/repair.ts) |
| Bulbul | Speaks titles, notices and help to the listener | [lib/publish.ts](lib/publish.ts), [scripts/make-help.ts](scripts/make-help.ts) |
| Dictate | Cleans up the spoken recap | [app/api/pages/[id]/recap/route.ts](app/api/pages/%5Bid%5D/recap/route.ts) |
| Token Factory (Gemma 4) | Says whether a photographed page has a picture, and describes it | [lib/notes.ts](lib/notes.ts) |
| Managed Agents | Finds hard words, looks them up on Wikipedia and Wiktionary, and explains them | [lib/word-agent.ts](lib/word-agent.ts), [scripts/agent.ts](scripts/agent.ts) |
| Voice Agents | Lets a listener ask about the page out loud. It answers from that page only | [components/call.ts](components/call.ts), [talk/route.ts](app/api/listen/%5BpublicId%5D/talk/route.ts) |
| Cowork | An agent there can find you a page, check a reading and ask you about a page on later days, through [Vachan's connector](cowork/README.md) | [app/api/mcp/route.ts](app/api/mcp/route.ts), [lib/connector.ts](lib/connector.ts) |
| Mayura | Translates a listener's note for the reader, and a page for a listener who does not know its language | [app/api/listen/[publicId]/notes/route.ts](app/api/listen/%5BpublicId%5D/notes/route.ts), [translate/route.ts](app/api/listen/%5BpublicId%5D/translate/route.ts) |

Calls to Sarvam go through [lib/sarvam.ts](lib/sarvam.ts), on the server only. Cowork works the other way round: it calls Vachan.

## How accurate it is

Real people reading Hindi and Marathi (FLEURS, recordings not used for tuning):

| | Hindi | Marathi |
|---|---:|---:|
| Correct words left unmarked | 1053 of 1084 (97.1%) | 582 of 624 (93.3%) |
| Skipped words marked | 42 of 42 | 34 of 34 |
| Changed words marked | 42 of 42 | 34 of 34 |
| Scanning mistakes marked | 37 of 37 | 31 of 31 |

For the last three rows the *page* was altered, not the speech. A word really misspoken can be harder to catch. Marathi misses our own goal of at most 3 false marks per 100 words. Details, noise tests and limits: [docs/accuracy.md](docs/accuracy.md).

On the live site, marks came back a median of **0.95 s** after a sentence was sent (95% within 1.55 s, 23 sentences, one reader, from India).

## Languages

A full page has gone from reading to talking book in ten languages: Hindi, Marathi, Bengali, Tamil, Telugu, Kannada, Malayalam, Gujarati, Punjabi and Odia. **Only Hindi and Marathi were measured with real voices.** The other eight were tried with a computer voice only, and older spellings in those books get more marks.

The interface is in the same ten languages and English. The translations were made by machine (Sarvam 105B). Hindi and Marathi were edited afterwards. No native speaker has reviewed any of them yet.

## Run it

You need Node 22.18 or later, a [Sarvam key](https://indus.sarvam.ai/key-management), a Postgres database and a private Vercel Blob store.

```sh
npm install
cp .env.example .env     # fill it in; every line is explained there
npm run migrate
npm run agent            # puts the word-notes agent in your Sarvam account
npm run dev              # http://localhost:3000
```

```sh
npm test                 # logic: matching, cutting, book, consent, memory
npm run test:db          # the spending limit, and what happens when the agent fails
npx playwright install chromium && npm run test:e2e    # whole journeys in a browser
```

More: [architecture](docs/architecture.md) · [API](docs/api.md) · [testing](docs/testing.md) · [deployment](docs/deploy.md) · [decision log](docs/log.md)

Built with Next.js 16, React 19, TypeScript, Postgres (Neon), Vercel Blob and ffmpeg. Plain CSS.

## Privacy

You do not need an account. A signed cookie marks which pages are yours. If you want the same pages on another device, you can sign in with a code sent to your email; the address is kept by Neon's sign-in service in our database and shown to nobody. If you turn on the reminder, we keep the address your browser gives for notifications until you turn it off. A club sees the name you give it and nothing else. *Delete everything about me* on the account page removes your pages, recordings, links, clubs, messages and sign-in at once. Recordings are private until you publish, and deleting a page deletes its files and its link. Copied voices go at publication or after 24 hours; unfinished pages after 30 days. Audio, photos and text are sent to Sarvam for processing. The agent looks words up on the web; its conversation is deleted after each page. If a listener asks the page helper something, their voice goes to Sarvam Voice Agents, which keeps a log of calls for the site's owner.

## Limits

- It does not catch every mistake. Numbers written as digits and words in another script are not checked.
- Picture descriptions and word notes can be wrong. In a trial, an Odia lamp was explained as a stool. That is why the reader sees them first.
- The page helper can be wrong too. Real calls were tried in Hindi only, with a computer voice.
- One person besides the author has read a full page in the app: a college friend, in Marathi, on 27 December. They got 14 marks on six sentences, too many, and stopped at the first one without settling it. [What changed after that](docs/log.md#27-december-2026). No blind listener or screen reader user has tried it yet. All other tests used recordings and computer voices.
- The first screen shows when a page is due again. A reminder is a browser notification: it can come up to an hour late, an iPhone must have the site on its Home Screen first, and it was tried in Chrome on Windows only. You can also put the days in your own calendar, or set up a scheduled task in [Cowork](cowork/README.md).
- No real club has used this yet, and no club has joined the fortnight. The example club is five computer voices. Clubs, classes, requests and signing in were tested with several browsers, not with several people.
- A page counts as harder or easier by the length of its sentences and words only.
- A page translated for a listener is a computer's translation, shown as text only. It can be wrong, and pages over 3,000 characters are refused.
- Each visitor can use about ₹15 of processing a day, and the whole site ₹150. The finished sample always plays.
- One page at a time, about 6,000 characters. Photos up to 4 MB.
- You must have the right to share a page. The app asks, but cannot check.

## Books and rights

The sample texts are by authors who died more than 60 years ago, from Wikisource: Premchand (*Idgah*), Lakshmibai Tilak (*Smritichitre*), Rabindranath Tagore (*Kabuliwala*), Kalki (*Parthiban Kanavu*), Sripada Subrahmanya Sastry, Galaganatha, Vengayil Kunhiraman Nayanar, M. K. Gandhi, Mohan Singh Vaid and Fakir Mohan Senapati (*Rebati*). Exact links are in [lib/samples.json](lib/samples.json) and, for the scene from *Idgah*, in [lib/parts.json](lib/parts.json).

The scanned pages are public domain, except the Kannada one: *Kannadigara Karma Kathe*, from [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Kannadigara_Karma_Kathe.pdf), CC BY-SA 3.0. The accuracy test uses [FLEURS](https://huggingface.co/datasets/google/fleurs) (Google, CC BY 4.0).

Code: [MIT](LICENSE).
