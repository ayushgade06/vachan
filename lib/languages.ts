// Everything that differs by language, as data. Odia is `od-IN` on most Sarvam
// endpoints and `or-IN` on Dictate, so that one endpoint gets its own code.

export const LANGUAGES = {
  'hi-IN': { name: 'हिन्दी', english: 'Hindi', voice: 'simran_hi_narration' },
  'mr-IN': { name: 'मराठी', english: 'Marathi', voice: 'neha_mr_narration' },
  'bn-IN': { name: 'বাংলা', english: 'Bengali', voice: 'roopa_bn_conversational' },
  'ta-IN': { name: 'தமிழ்', english: 'Tamil', voice: 'meenakshi_ta_narration' },
  'te-IN': { name: 'తెలుగు', english: 'Telugu', voice: 'kavitha_te_narration' },
  'kn-IN': { name: 'ಕನ್ನಡ', english: 'Kannada', voice: 'chaitra_kn_narration' },
  'ml-IN': { name: 'മലയാളം', english: 'Malayalam', voice: 'anagha_ml_companion' },
  'gu-IN': { name: 'ગુજરાતી', english: 'Gujarati', voice: 'pooja_gu_conversational' },
  'pa-IN': { name: 'ਪੰਜਾਬੀ', english: 'Punjabi', voice: 'harpreet_pa_narration' },
  'od-IN': { name: 'ଓଡ଼ିଆ', english: 'Odia', voice: 'debasish_or_narration' },
} as const

export type Lang = keyof typeof LANGUAGES
export const LANGS = Object.keys(LANGUAGES) as Lang[]
export const isLang = (v: unknown): v is Lang => typeof v === 'string' && v in LANGUAGES
export const dictateCode = (l: Lang) => (l === 'od-IN' ? 'or-IN' : l)

/** BCP 47 code for the lang attribute. Sarvam writes Odia as `od`; the standard code is `or`. */
export const tag = (lang: string) => (lang.startsWith('od') ? 'or' : lang.slice(0, 2))
