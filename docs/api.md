# API

All routes are for this app's own pages. Failures look like `{"error": {"code", "message", "retryable"}}`. "Owner" means the browser holding the signed cookie that created the page.

| Route | Who | What |
|---|---|---|
| `POST /api/pages` | anyone | Start a page: `{sampleId}` (also a scene with parts), `{scanId}`, `{clubPage}` or `{request}` for one you have claimed, `{turnOf}` for a page a friend has read, `{text, …}`, or a form with a photo |
| `GET /api/pages/:id` | owner | The page. While a scan is being read, asks Document AI how far it is |
| `PATCH /api/pages/:id` | owner | `{action: "start"}` begins reading, `{action: "endHere"}` ends the page early, `reopen` opens a published page to fix a sentence, `settle` answers a listener's mark, `list` puts it in the library, `said` ends a hard word |
| `DELETE /api/pages/:id` | owner | Deletes the page, its files and its public link |
| `GET /api/pages/:id/photo` | owner | The scan |
| `POST /api/pages/:id/segments` | owner | One stretch of reading (WAV, `clientId`, `sequence`, optional `sentenceId` for a re-read) |
| `PATCH /api/pages/:id/sentences/:sid` | owner | Correct the text of a sentence before reading |
| `GET /api/pages/:id/sentences/:sid/audio` | owner | Hear it. `?take=before` is the version before a fix, `?word=n` the moment around one word |
| `POST /api/mismatches/:id/resolve` | owner | `keep`, `page_error` with the right text, or `repair` |
| `GET`, `DELETE /api/voice`, `POST /api/voice/consent` | reader | Ask for the words to say, give consent, delete the copy |
| `/api/pages/:id/recap` | owner | Record, hear or remove the recap. With `missed` in the form, only the points left out last time are asked for, and the recording listeners hear stays |
| `POST /api/pages/:id/talk` | owner | Opens one voice conversation about the page. An extra |
| `PUT`, `DELETE /api/plan` | the reader | `{title, by, at, after}`: a book, a last day, an hour, and what comes before it |
| `GET /api/pages/:id/notes` | owner | What AI wrote about the page: `{picture, words, looking}`. `looking` means word notes may still arrive |
| `GET`, `POST /api/pages/:id/publish` | owner | A suggested title; build and publish the book, with the `picture` and `words` the reader kept. Refused while marks are open |
| `GET /api/listen/:publicId` | anyone with the link | Title, sentences, times, notes |
| `GET /api/listen/:publicId/audio` | anyone with the link | The recording, with byte ranges. `?part=` gives the title, notice, picture or recap |
| `GET /api/listen/:publicId/epub` | anyone with the link | The EPUB 3 file |
| `POST /api/listen/:publicId/notes` | anyone with the link | Leave a spoken note |
| `POST /api/listen/:publicId/translate` | anyone with the link | `{language}` gives the page as text in that language. Counts against the listener's limit, and 3,000 characters at most |
| `POST /api/listen/:publicId/talk` | anyone with the link | Opens one call with the page helper: a signed address at Sarvam and the page text. Two minutes at most; refused once a third of a day's limit is used |
| `/api/notes/:id` | owner | Hear or delete a note |
| `POST /api/clubs` | anyone, up to ten a day | Start a club: `{name, myName, book}` for a sample book, or `{name, myName, title, language, pages}`. With `classroom` it is a class, and its invitation is a code of ten signs |
| `GET /api/clubs/:publicId` | anyone with the link | The club's shelf. Members also get names, the invitation and what they may do |
| `POST /api/clubs/:publicId` | see action | `join` with the invitation. Members: `claim`, `release`, `leave`. `vote` for the next page. The host can `release` any page, also a finished one. Host: `remove`, `rename`, `end`, `list`, `contest` to join or leave the fortnight, `meet` with a day and hour in India, or without one to cancel. A class refuses `vote`, `list`, `contest` and `meet` |
| `GET`, `POST /api/club-pages/:id` | members | The talk about a page. Until you have read or heard the page the answer is `{open: false}`. Actions: `start`, `heard`, `say`, `retell`, `remove` |
| `GET`, `POST /api/requests` | anyone, five a day | Open requests; ask for a page: `{title, author, language, detail}`. A finished request is listed only for the person who asked and the person who read |
| `POST /api/requests/hear` | anyone | A request said aloud, up to 20 seconds, as form fields to check. Saves nothing. Refused once a third of a day's limit is used |
| `POST /api/requests/:id` | see action | `claim` (with a club, if you like; three at a time), `release`; `remove` and `release` for the person who asked |
| `POST /api/listen/:publicId/heard` | anyone | Counts a listen, once per visitor per day |
| `POST /api/listen/:publicId/ears` | anyone but the reader | `{sentence}` marks a sentence as wrong, `{}` says all of it is right |
| `POST /api/reports` | anyone who can see the thing | `{kind, target}`. Two signed-in people reporting the same thing hides it; in a club, any two members |
| `POST`, `PUT`, `DELETE /api/account` | anyone | Send a code; sign in with it, `{email, code}`, then `{keep}` if this browser has pages of its own; sign out, or `?forever` to delete everything |
| `POST /api/mcp` | anyone | The connector for Sarvam Cowork: MCP over HTTP with `find_page`, `check_reading`, `open_page`, `club_status` and `pages_wanted`. It only reads, and costs no credits. See [cowork/README.md](../cowork/README.md) |
| `POST`, `DELETE /api/reminders` | the reader | Turn the evening reminder on or off for this browser: its push `endpoint` and `keys`. Only the push services of browsers are accepted |
| `GET /api/cron/evening` | Vercel, with `CRON_SECRET` | Sends the reminder: once a day at most, and not to someone who has read today |
| `GET /api/cron` | Vercel, with `CRON_SECRET` | Deletes copied voices after 24 hours and unfinished pages after 30 days |

Codes the screens handle by name: `limit`, `consent`, `off_page`, `file`, `state`, `not_found`, `sarvam`.
