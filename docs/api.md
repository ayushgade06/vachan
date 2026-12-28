# API

All routes are for this app's own pages. Failures look like `{"error": {"code", "message", "retryable"}}`. "Owner" means the browser holding the signed cookie that created the page.

| Route | Who | What |
|---|---|---|
| `POST /api/pages` | anyone | Start a page: `{sampleId}`, `{scanId}`, `{clubPage}` for a page you have claimed, `{text, …}`, or a form with a photo |
| `GET /api/pages/:id` | owner | The page. While a scan is being read, asks Document AI how far it is |
| `PATCH /api/pages/:id` | owner | `{action: "start"}` begins reading, `{action: "endHere"}` ends the page early |
| `DELETE /api/pages/:id` | owner | Deletes the page, its files and its public link |
| `GET /api/pages/:id/photo` | owner | The scan |
| `POST /api/pages/:id/segments` | owner | One stretch of reading (WAV, `clientId`, `sequence`, optional `sentenceId` for a re-read) |
| `PATCH /api/pages/:id/sentences/:sid` | owner | Correct the text of a sentence before reading |
| `GET /api/pages/:id/sentences/:sid/audio` | owner | Hear it. `?take=before` is the version before a fix, `?word=n` the moment around one word |
| `POST /api/mismatches/:id/resolve` | owner | `keep`, `page_error` with the right text, or `repair` |
| `GET`, `DELETE /api/voice`, `POST /api/voice/consent` | reader | Ask for the words to say, give consent, delete the copy |
| `/api/pages/:id/recap` | owner | Record, hear or remove the recap |
| `GET /api/pages/:id/notes` | owner | What AI wrote about the page: `{picture, words, looking}`. `looking` means word notes may still arrive |
| `GET`, `POST /api/pages/:id/publish` | owner | A suggested title; build and publish the book, with the `picture` and `words` the reader kept. Refused while marks are open |
| `GET /api/listen/:publicId` | anyone with the link | Title, sentences, times, notes |
| `GET /api/listen/:publicId/audio` | anyone with the link | The recording, with byte ranges. `?part=` gives the title, notice, picture or recap |
| `GET /api/listen/:publicId/epub` | anyone with the link | The EPUB 3 file |
| `POST /api/listen/:publicId/notes` | anyone with the link | Leave a spoken note |
| `POST /api/listen/:publicId/translate` | anyone with the link | `{language}` gives the page as text in that language. Counts against the listener's limit, and 3,000 characters at most |
| `POST /api/listen/:publicId/talk` | anyone with the link | Opens one call with the page helper: a signed address at Sarvam and the page text. Two minutes at most; refused once a third of a day's limit is used |
| `/api/notes/:id` | owner | Hear or delete a note |
| `POST /api/clubs` | anyone, up to ten a day | Start a club: `{name, myName, book}` for a sample book, or `{name, myName, title, language, pages}` |
| `GET /api/clubs/:publicId` | anyone with the link | The club's shelf. Members also get names, the invitation and what they may do |
| `POST /api/clubs/:publicId` | see action | `join` with the invitation. Members: `claim`, `release`, `leave`. Host: `remove`, `rename`, `end` |
| `GET`, `POST /api/club-pages/:id` | members | The talk about a page. Until you have read or heard the page the answer is `{open: false}`. Actions: `start`, `heard`, `say`, `retell`, `remove` |
| `POST /api/reports` | anyone who can see the thing | `{kind, target}`. Two people reporting the same thing hides it |
| `POST`, `PUT`, `DELETE /api/account` | anyone | Send a code; sign in with it, `{email, code}`, then `{keep}` if this browser has pages of its own; sign out, or `?forever` to delete everything |
| `POST /api/mcp` | anyone | The connector for Sarvam Cowork: MCP over HTTP with `find_page`, `check_reading` and `open_page`. It only reads, and costs no credits. See [cowork/README.md](../cowork/README.md) |
| `GET /api/cron` | Vercel, with `CRON_SECRET` | Deletes copied voices after 24 hours and unfinished pages after 30 days |

Codes the screens handle by name: `limit`, `consent`, `off_page`, `file`, `state`, `not_found`, `sarvam`.
