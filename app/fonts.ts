import {
  Hind_Siliguri, Mukta, Mukta_Mahee, Mukta_Malar, Mukta_Vaani, Noto_Sans_Kannada, Noto_Sans_Malayalam, Noto_Sans_Oriya, Noto_Sans_Telugu,
  Noto_Serif_Gujarati, Noto_Serif_Malayalam, Noto_Serif_Oriya, Tiro_Bangla, Tiro_Devanagari_Hindi, Tiro_Devanagari_Marathi, Tiro_Gurmukhi, Tiro_Kannada, Tiro_Tamil, Tiro_Telugu,
} from 'next/font/google'

// Each face covers its own script, so the browser downloads only what the page on screen needs.
// Only Devanagari and Latin are loaded ahead of time, because the first page is in Hindi.
const hi = Tiro_Devanagari_Hindi({ weight: '400', subsets: ['devanagari'], variable: '--f-hi', display: 'swap' })
const mr = Tiro_Devanagari_Marathi({ weight: '400', subsets: ['devanagari'], variable: '--f-mr', display: 'swap', preload: false })
const bn = Tiro_Bangla({ weight: '400', subsets: ['bengali'], variable: '--f-bn', display: 'swap', preload: false })
const ta = Tiro_Tamil({ weight: '400', subsets: ['tamil'], variable: '--f-ta', display: 'swap', preload: false })
const te = Tiro_Telugu({ weight: '400', subsets: ['telugu'], variable: '--f-te', display: 'swap', preload: false })
const kn = Tiro_Kannada({ weight: '400', subsets: ['kannada'], variable: '--f-kn', display: 'swap', preload: false })
const pa = Tiro_Gurmukhi({ weight: '400', subsets: ['gurmukhi'], variable: '--f-pa', display: 'swap', preload: false })
const ml = Noto_Serif_Malayalam({ weight: '400', subsets: ['malayalam'], variable: '--f-ml', display: 'swap', preload: false })
const gu = Noto_Serif_Gujarati({ weight: '400', subsets: ['gujarati'], variable: '--f-gu', display: 'swap', preload: false })
const od = Noto_Serif_Oriya({ weight: '400', subsets: ['oriya'], variable: '--f-od', display: 'swap', preload: false })

const ui = Mukta({ weight: ['400', '600'], subsets: ['latin'], variable: '--u-hi', display: 'swap' })
const uBn = Hind_Siliguri({ weight: ['400', '600'], subsets: ['bengali'], variable: '--u-bn', display: 'swap', preload: false })
const uTa = Mukta_Malar({ weight: ['400', '600'], subsets: ['tamil'], variable: '--u-ta', display: 'swap', preload: false })
const uGu = Mukta_Vaani({ weight: ['400', '600'], subsets: ['gujarati'], variable: '--u-gu', display: 'swap', preload: false })
const uPa = Mukta_Mahee({ weight: ['400', '600'], subsets: ['gurmukhi'], variable: '--u-pa', display: 'swap', preload: false })
const uTe = Noto_Sans_Telugu({ weight: ['400', '600'], subsets: ['telugu'], variable: '--u-te', display: 'swap', preload: false })
const uKn = Noto_Sans_Kannada({ weight: ['400', '600'], subsets: ['kannada'], variable: '--u-kn', display: 'swap', preload: false })
const uMl = Noto_Sans_Malayalam({ weight: ['400', '600'], subsets: ['malayalam'], variable: '--u-ml', display: 'swap', preload: false })
const uOd = Noto_Sans_Oriya({ weight: ['400', '600'], subsets: ['oriya'], variable: '--u-od', display: 'swap', preload: false })

export const fonts = [hi, mr, bn, ta, te, kn, pa, ml, gu, od, ui, uBn, uTa, uGu, uPa, uTe, uKn, uMl, uOd].map((f) => f.variable).join(' ')
