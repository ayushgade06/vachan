// npm run agent — creates the word-notes agent in your Sarvam account, or updates it to match lib/word-agent.ts, and makes it live.
import { agents } from '../lib/sarvam.ts'
import { wordAgent } from '../lib/word-agent.ts'

try {
  const { name, instructions, settings } = wordAgent
  const list = await agents<{ data: { id: string; name: string }[] }>('/v2/agents?limit=100')
  let id = list.data.find((a) => a.name === name)?.id
  if (id) {
    await agents(`/v1/agents/${id}/settings`, settings, 'PUT')
    await agents(`/v1/agents/${id}/files/AGENT.md`, { data: instructions }, 'PUT')
  } else id = (await agents<{ id: string }>('/v2/agents', { name, instructions, settings })).id
  await agents(`/v2/agents/${id}/versions`, { note: 'From lib/word-agent.ts' }).catch((e) => { if (e.statusCode !== 409) throw e }) // nothing changed
  await agents(`/v2/agents/${id}/deploy`, {})
  console.log(`${name} is live (${id})`)
} catch (e) {
  console.error(e)
  process.exit(1)
}
