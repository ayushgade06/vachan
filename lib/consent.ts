// A spoken permission with three random words, so an old recording cannot be reused.

import { sign, unsign } from './session.ts'
import type { Lang } from './languages.ts'
import { align, editDistance, type Heard } from './align.ts'
import { displayWords, norm } from './text.ts'

export const PHRASES: Record<Lang, { say: string; words: string[] }> = {
  'hi-IN': { say: 'यह मेरी आवाज़ है और मैं अनुमति देता हूँ', words: ['कमल', 'नदी', 'सूरज', 'बादल', 'किताब', 'पहाड़', 'चाँदनी', 'दीपक', 'जंगल', 'मोती'] },
  'mr-IN': { say: 'हा माझा आवाज आहे आणि माझी परवानगी आहे', words: ['कमळ', 'नदी', 'सूर्य', 'पाऊस', 'पुस्तक', 'डोंगर', 'चांदणे', 'दिवा', 'जंगल', 'मोती'] },
  'bn-IN': { say: 'এটা আমার গলা এবং আমি অনুমতি দিচ্ছি', words: ['পদ্ম', 'নদী', 'সূর্য', 'মেঘ', 'বই', 'পাহাড়', 'বাগান', 'প্রদীপ', 'জঙ্গল', 'মুক্তা'] },
  'ta-IN': { say: 'இது என் குரல் நான் அனுமதி தருகிறேன்', words: ['தாமரை', 'நதி', 'சூரியன்', 'மேகம்', 'புத்தகம்', 'மலை', 'நிலவு', 'விளக்கு', 'காடு', 'முத்து'] },
  'te-IN': { say: 'ఇది నా గొంతు నేను అనుమతి ఇస్తున్నాను', words: ['తామర', 'నది', 'సూర్యుడు', 'మేఘం', 'పుస్తకం', 'కొండ', 'వెన్నెల', 'దీపం', 'అడవి', 'ముత్యం'] },
  'kn-IN': { say: 'ಇದು ನನ್ನ ಧ್ವನಿ ನಾನು ಅನುಮತಿ ನೀಡುತ್ತೇನೆ', words: ['ಕಮಲ', 'ನದಿ', 'ಸೂರ್ಯ', 'ಮೋಡ', 'ಪುಸ್ತಕ', 'ಬೆಟ್ಟ', 'ಹೂವು', 'ದೀಪ', 'ಕಾಡು', 'ಮುತ್ತು'] },
  'ml-IN': { say: 'ഇത് എന്റെ ശബ്ദമാണ് ഞാൻ അനുമതി നൽകുന്നു', words: ['താമര', 'നദി', 'സൂര്യൻ', 'മേഘം', 'പുസ്തകം', 'മല', 'നിലാവ്', 'വിളക്ക്', 'കാട്', 'മുത്ത്'] },
  'gu-IN': { say: 'આ મારો અવાજ છે અને હું પરવાનગી આપું છું', words: ['કમળ', 'નદી', 'સૂરજ', 'વાદળ', 'પુસ્તક', 'પહાડ', 'ચાંદની', 'દીવો', 'જંગલ', 'મોતી'] },
  'pa-IN': { say: 'ਇਹ ਮੇਰੀ ਆਵਾਜ਼ ਹੈ ਅਤੇ ਮੈਂ ਇਜਾਜ਼ਤ ਦਿੰਦਾ ਹਾਂ', words: ['ਕਮਲ', 'ਨਦੀ', 'ਸੂਰਜ', 'ਬੱਦਲ', 'ਕਿਤਾਬ', 'ਪਹਾੜ', 'ਚਾਨਣੀ', 'ਦੀਵਾ', 'ਜੰਗਲ', 'ਮੋਤੀ'] },
  'od-IN': { say: 'ଏହା ମୋର ସ୍ୱର ଏବଂ ମୁଁ ଅନୁମତି ଦେଉଛି', words: ['ପଦ୍ମ', 'ନଦୀ', 'ସୂର୍ଯ୍ୟ', 'ମେଘ', 'ବହି', 'ପାହାଡ଼', 'ଫୁଲ', 'ଦୀପ', 'ଜଙ୍ଗଲ', 'ମୁକ୍ତା'] },
}

export function makeChallenge(reader: string, lang: Lang) {
  const pool = [...PHRASES[lang].words]
  const words = Array.from({ length: 3 }, () => pool.splice(crypto.getRandomValues(new Uint32Array(1))[0] % pool.length, 1)[0])
  const token = sign(Buffer.from(JSON.stringify({ reader, lang, words, until: Date.now() + 10 * 60_000 })).toString('base64url'))
  return { token, phrase: PHRASES[lang].say, words }
}

export function openChallenge(token: string, reader: string): { lang: Lang; words: string[] } | null {
  const raw = unsign(token)
  if (!raw) return null
  const c = JSON.parse(Buffer.from(raw, 'base64url').toString())
  return c.reader === reader && c.until > Date.now() ? c : null
}

/** All three random words must be heard in order, along with most of the permission sentence. */
export function consentHeard(heard: Heard[], lang: Lang, words: string[]): boolean {
  const h = heard.map((x) => norm(x.text, lang))
  let from = 0
  for (const w of words) {
    const at = h.findIndex((x, i) => i >= from && editDistance(x, norm(w, lang)) <= 0.4)
    if (at < 0) return false
    from = at + 1
  }
  const sentence = displayWords(PHRASES[lang].say)
  const a = align(sentence, heard, 0, lang, { only: [0, sentence.length] })
  const said = h.filter((x) => sentence.some((s) => editDistance(x, norm(s, lang)) <= 0.5)).length
  return !a.offPage || said >= sentence.length * 0.5
}
