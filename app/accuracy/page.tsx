import type { Metadata } from 'next'
import { Mast } from '@/components/Mast'
import data from '@/docs/accuracy.json'
import { uiLanguage } from '@/lib/ui'

export const metadata: Metadata = { title: 'How accurate is it?' }

type Row = { set: string; lang: string; n: number; good: number }
const rows = data.rows as Row[]
const cell = (set: string, lang: string) => {
  const r = rows.find((x) => x.set === set && x.lang === lang)
  return r ? <td>{r.good} of {r.n}{r.n >= 100 && <><br /><span className="hint">{((100 * r.good) / r.n).toFixed(1)}%</span></>}</td> : <td>Not tested</td>
}
function Table({ caption, lines }: { caption: string; lines: [string, string][] }) {
  return (
    <div className="scroll"><table className="table">
      <caption className="sr">{caption}</caption>
      <thead><tr><th scope="col">Test</th><th scope="col">Hindi</th><th scope="col">Marathi</th></tr></thead>
      <tbody>{lines.map(([set, label]) => <tr key={set}><th scope="row">{label}</th>{cell(set, 'hi-IN')}{cell(set, 'mr-IN')}</tr>)}</tbody>
    </table></div>
  )
}

export default async function Page() {
  return (
    <>
      <Mast ui={await uiLanguage()} />
      <main className="plainpage" id="main" lang="en" style={{ paddingBottom: 72 }}>
        <h1 className="big">How accurate is it?</h1>
        <p>We measured the part that decides whether a word gets a mark. The recordings are real people reading in Hindi and Marathi, from the public FLEURS set (Google, CC BY 4.0). The rules were tuned on one group of recordings. The numbers below come from a different group.</p>
        <section className="stack">
          <h2>Real voices</h2>
          <Table caption="Results with real voices" lines={[
            ['Correct words left unmarked', 'Correctly read words that got no mark'],
            ['Skipped word caught', 'Skipped words that got a mark'],
            ['Different word caught', 'Changed words that got a mark'],
            ['Scan error noticed', 'Scanning mistakes that got a mark'],
          ]} />
          <p className="hint">For the last three, we changed the text of the page and kept the recording. A reader who really says the wrong word may be harder to catch, because speech recognition sometimes corrects them silently. The next table tests that.</p>
        </section>
        <section className="stack">
          <h2>The same voices with background noise</h2>
          <Table caption="Results with background noise" lines={[
            ['Correct words left unmarked (noise, 10 dB)', 'Correctly read words that got no mark'],
            ['Skipped word caught (noise, 10 dB)', 'Skipped words that got a mark'],
            ['Different word caught (noise, 10 dB)', 'Changed words that got a mark'],
            ['Scan error noticed (noise, 10 dB)', 'Scanning mistakes that got a mark'],
          ]} />
        </section>
        <section className="stack">
          <h2>Mistakes really spoken, by a computer voice</h2>
          <Table caption="Results with spoken mistakes" lines={[
            ['Synthetic voice: skipped word', 'Skipped words caught'],
            ['Synthetic voice: different word', 'Changed words caught'],
            ['Synthetic voice: similar sound', 'Similar-sounding words caught'],
          ]} />
          <p className="hint">The one that was missed: the voice said ताली where the page had थाली, and recognition wrote थाली.</p>
        </section>
        <section className="stack">
          <h2>What this means for you</h2>
          <p>In Hindi, about 3 in every 100 words you read correctly will still get a mark. In Marathi it is about 7, which is more than we want. One tap on “I read it right” clears it. No word on the page ever changes unless you choose it.</p>
          <p>Numbers written as digits and words in another script are not checked. The other eight languages run on the same rules, and were tried only with computer voices, so we give no accuracy figure for them.</p>
          <p>We do not promise to catch every mistake. Vachan has not yet been tested by a blind listener.</p>
        </section>
      </main>
    </>
  )
}
