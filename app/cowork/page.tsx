import type { Metadata } from 'next'
import { Mast } from '@/components/Mast'
import { SAMPLE_BOOK } from '@/lib/sample-book'
import { uiLanguage } from '@/lib/ui'

export const metadata: Metadata = { title: 'Plan your reading with Sarvam Cowork' }

const SITE = 'https://vachan-gamma.vercel.app'

export default async function Page() {
  return (
    <>
      <Mast ui={await uiLanguage()} />
      <main className="plainpage" id="main" lang="en" style={{ paddingBottom: 72 }}>
        <h1 className="big">Plan your reading with Sarvam Cowork</h1>
        <p>A reading resolution needs someone who asks every day. An agent in Sarvam Cowork can be that someone. Connect it to Vachan once, and it can do three things.</p>
        <section className="stack">
          <h2>What the agent can do</h2>
          <p><b>Find a page.</b> It gives you a question, the first sentence and a link, in any of the ten languages.</p>
          <p><b>Check a reading.</b> Give it the printed text and what was read. It lists the words left out, changed and added.</p>
          <p><b>Ask you about it later.</b> Give it the link of a page you published. It asks what you remember, and knows the days to ask: after 1, 3 and 9 days.</p>
        </section>
        <section className="stack">
          <h2>Connect it</h2>
          <ol className="stack steps">
            <li>Open <a href="https://indus.sarvam.ai/indus" target="_blank" rel="noreferrer">Sarvam Cowork</a>, then Connectors, and add a custom MCP server.</li>
            <li>Name it Vachan and paste this address: <code>{SITE}/api/mcp</code></li>
            <li>Choose no sign-in. Sarvam reviews every new connector, so it may take a while before it works.</li>
          </ol>
        </section>
        <section className="stack">
          <h2>Then ask</h2>
          <p>“Find me a page to read in Marathi today.”</p>
          <p>“Ask me about this page, one question at a time: <code>{SITE}/listen/{SAMPLE_BOOK}</code>”</p>
          <p>Every evening, as a scheduled task: “Use Vachan. Find me a Hindi page to read. Send me the question and the link.”</p>
        </section>
        <p className="hint">The connector only reads. It costs no credits and stores nothing. It can open a page only if you give it that page’s link. <a href="https://github.com/ayushgade06/vachan/tree/main/cowork">How it is built</a></p>
      </main>
    </>
  )
}
