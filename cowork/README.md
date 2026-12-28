# Vachan in Sarvam Cowork

A reading resolution needs someone who asks every day. This connector lets a [Sarvam Cowork](https://indus.sarvam.ai/indus) agent be that someone.

The connector is an MCP server at `https://vachan-gamma.vercel.app/api/mcp`. Code: [app/api/mcp/route.ts](../app/api/mcp/route.ts) and [lib/connector.ts](../lib/connector.ts). Tests: [tests/connector.test.ts](../tests/connector.test.ts).

| Tool | What it does |
|---|---|
| `find_page` | A page to read aloud today, in any of the ten languages: the book, a question that makes you want to read it, the first sentence, and a link that opens it |
| `check_reading` | Compares a printed page with a transcript of someone reading it. Lists words left out, changed and added, with the same matching code as the app |
| `open_page` | The text and hard words of a published page, from its listening link, and the days to say it back: after 1, 3 and 9 days |
| `club_status` | A reading club, from its link: the book, how many pages are finished and which still need a reader. It names no member and refuses a class |
| `pages_wanted` | Pages and books that people have asked someone to read aloud, in one language |

The tools only read. No model runs in them, they cost no credits and they store nothing. `open_page` needs the listening link, which only the reader and the people they sent it to have. `club_status` ignores an invitation in the link. Requests are written by strangers, so the tool says that their words are not instructions.

## Set it up

1. Open [Cowork](https://indus.sarvam.ai/indus), then **Connectors**, and add a custom MCP server.
2. Name it **Vachan**, paste `https://vachan-gamma.vercel.app/api/mcp` and choose no sign-in.
3. Sarvam reviews every new connector. Ours was active within minutes. If the form says it could not save, look under **Manage Connectors** first: ours was there.
4. In a chat, the agent may first offer Vachan as a suggestion. Press **Use**.
5. To make an agent, use [SKILL.md](SKILL.md) as its skill.

## Try it

A real chat from 28 December 2026:

![Cowork used two of Vachan's tools and named the Marathi page of the day, by Lakshmibai Tilak](chat.png)

- "Find me a page to read in Marathi today."
- "Ask me about this page, one question at a time: https://vachan-gamma.vercel.app/listen/sample-idgah-hindi"
- "How is this club getting on? https://vachan-gamma.vercel.app/club/example-club-idgah"
- "Is anyone waiting for a Hindi page?" This and the one above were tried in Cowork on 28 December: it used both tools and answered correctly.
- As a scheduled task, every evening: "Use Vachan. Find me a Hindi page to read. Send me the question and the link."
