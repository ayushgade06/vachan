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

## Data

`lib/schema.sql` is the whole schema: `pages`, `sentences`, `segments` (recordings and their words), `takes` (each version of a sentence), `mismatches` (marks), `recaps`, `voices`, `publications`, `notes`, `usage`.

## Safety

- The Sarvam key exists only on the server.
- Readers are anonymous. A signed, HTTP-only cookie holds a random id. Every page, sentence, mark and note is checked against it.
- Files are private. Each is served by a route that checks who is asking.
- Uploads are recognised by their bytes, not their names, and limited in size.
- Pages run under a content security policy with a fresh nonce. Requests from other sites are refused.
- Spending is limited per reader and per day in the database, under a lock, so parallel requests cannot pass the limit together.
