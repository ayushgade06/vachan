import { cookies, headers } from 'next/headers'
import { dictionary, isUi } from './i18n.ts'

/** The language of the buttons: the reader's choice, else what the browser asks for, else English. */
export async function uiLanguage(): Promise<string> {
  const chosen = (await cookies()).get('vachan_ui')?.value
  if (isUi(chosen)) return chosen
  const asked = ((await headers()).get('accept-language') ?? '').split(',').map((x) => x.trim().slice(0, 2).toLowerCase()).map((x) => (x === 'or' ? 'od' : x))
  return asked.find(isUi) ?? 'en'
}
export async function words() {
  return dictionary(await uiLanguage())
}
