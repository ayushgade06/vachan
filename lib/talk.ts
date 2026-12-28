import { ApiError } from './errors.ts'
import { LANGUAGES, type Lang } from './languages.ts'
import { meterFor, spare } from './limits.ts'
import { canTalk, openCall } from './sarvam.ts'

/** What the browser needs to talk with the page helper: a short-lived address, and the page it may speak about. */
export async function talk(who: string, title: string, lang: Lang, text: string): Promise<Response> {
  if (!canTalk()) throw new ApiError(404, 'not_found', 'The helper is not available now.')
  if (!(await spare(who))) throw new ApiError(429, 'limit', "Today's limit is reached. It opens again within a day.")
  const url = await openCall(meterFor(who)), language = LANGUAGES[lang].english
  return Response.json({ url, start: { initial_language_name: language, agent_variables: { page_title: title, page_language: language, page_text: text } } })
}
