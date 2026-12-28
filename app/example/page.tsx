import type { Metadata } from 'next'
import { Example } from '@/components/Example'
import { Mast } from '@/components/Mast'
import example from '@/lib/example.json'
import samples from '@/lib/samples.json'
import { splitSentences } from '@/lib/text'
import { uiLanguage } from '@/lib/ui'

export const metadata: Metadata = { title: 'Watch it work', description: 'One page read aloud with three planted mistakes, and how Vachan finds them. No microphone needed.' }

export default async function Page() {
  return (
    <>
      <Mast ui={await uiLanguage()} />
      <Example data={example} next={splitSentences(samples.find((s) => s.id === 'hi2')!.text)[0]} />
    </>
  )
}
