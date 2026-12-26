import en from './i18n/en.json' with { type: 'json' }
import bn from './i18n/bn.json' with { type: 'json' }
import gu from './i18n/gu.json' with { type: 'json' }
import hi from './i18n/hi.json' with { type: 'json' }
import kn from './i18n/kn.json' with { type: 'json' }
import ml from './i18n/ml.json' with { type: 'json' }
import mr from './i18n/mr.json' with { type: 'json' }
import od from './i18n/od.json' with { type: 'json' }
import pa from './i18n/pa.json' with { type: 'json' }
import ta from './i18n/ta.json' with { type: 'json' }
import te from './i18n/te.json' with { type: 'json' }

export type Key = keyof typeof en
export type Dictionary = Record<Key, string>
const ALL: Record<string, Partial<Dictionary>> = { en, bn, gu, hi, kn, ml, mr, od, pa, ta, te }

/** Accepts 'hi', 'hi-IN' or 'en'. Anything missing falls back to English. */
export const dictionary = (lang: string): Dictionary => ({ ...en, ...ALL[lang.slice(0, 2)] })
export const isUi = (v: string | undefined): v is string => !!v && v in ALL
export const fill = (s: string, v: Record<string, string | number> = {}) => s.replace(/\{(\w+)\}/g, (m, k) => String(v[k] ?? m))
