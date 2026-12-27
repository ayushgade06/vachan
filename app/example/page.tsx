import type { Metadata } from 'next'
import { Example } from '@/components/Example'
import { Mast } from '@/components/Mast'
import example from '@/lib/example.json'
import { SAMPLE_BOOK } from '@/lib/sample-book'
import { uiLanguage } from '@/lib/ui'

export const metadata: Metadata = { title: 'Watch it work', description: 'One page read aloud with three planted mistakes, and how Vachan finds them. No microphone needed.' }

export default async function Page() {
  return (
    <>
      <Mast ui={await uiLanguage()} />
      <Example data={example} sampleBook={SAMPLE_BOOK} />
    </>
  )
}
