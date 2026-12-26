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
npx vercel deploy --prod
```

`vercel link` and `vercel env pull` may add `.env*` to the end of `.gitignore`, after the exception for `.env.example`. Move the exception back below it.

Check the live site with the same browser tests used locally:

```sh
BASE_URL=https://your-site.vercel.app npx playwright test
```

`vercel.json` keeps the server in Singapore, close to the database, and runs the clean-up job at 02:00 IST.
