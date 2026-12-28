# Deployment

You need a Vercel account, a Postgres database and a Sarvam key.

```sh
npx vercel link
npx vercel blob create-store vachan-files --access private --region sin1   # connect it to the project when asked
npx vercel env add SARVAM_API_KEY production --sensitive
npx vercel env add DATABASE_URL production --sensitive
npx vercel env add COOKIE_SECRET production --sensitive     # openssl rand -hex 32
npx vercel env add CRON_SECRET production --sensitive       # openssl rand -hex 32
npm run migrate                                             # creates the tables; safe to run again
npm run agent                                               # creates or updates the word-notes agent; safe to run again
node --env-file=.env --env-file-if-exists=.env.local scripts/make-sample.ts   # the finished sample
node --env-file=.env --env-file-if-exists=.env.local scripts/make-club.ts     # the example club
node --env-file=.env --env-file-if-exists=.env.local scripts/make-part.ts     # the computer's lines in the scene
npx vercel deploy --prod
```

`vercel link` and `vercel env pull` may add `.env*` to the end of `.gitignore`, after the exception for `.env.example`. Move the exception back below it.

The voice helper is optional; without it the button does not appear. It needs an agent in [Voice Agents](https://indus.sarvam.ai/samvaad) with three input variables, `page_title`, `page_text` and `page_language`, told to answer from `page_text` only. Set its longest call to 2 minutes and commit a version. Then:

```sh
npx vercel env add SARVAM_AGENTS_KEY production --sensitive    # made in Voice Agents, API keys; the usual key does not work there
npx vercel env add SARVAM_VOICE_AGENT production               # orgs/<id>/workspaces/<id>/apps/<id>
```

Check the live site with the same browser tests used locally:

```sh
BASE_URL=https://your-site.vercel.app npx playwright test
```

`vercel.json` keeps the server in Singapore, close to the database, runs the clean-up job at 02:00 IST and sends the reminder at 20:00 IST. On the free plan each starts at any minute of that hour.

The reminder is optional; without its two keys the section does not appear. Make them with `npx web-push generate-vapid-keys` and add `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY` like the others.
