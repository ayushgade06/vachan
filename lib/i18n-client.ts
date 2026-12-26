// Types only, so the dictionaries themselves never enter the browser bundle.
import type en from './i18n/en.json'
export type Key = keyof typeof en
export type Dictionary = Record<Key, string>
export const fill = (s: string, v: Record<string, string | number> = {}) => s.replace(/\{(\w+)\}/g, (m, k) => String(v[k] ?? m))
