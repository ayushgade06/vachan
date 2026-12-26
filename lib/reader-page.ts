import { notFound } from 'next/navigation'
import { fullPage, type FullPage } from './pages.ts'
import { currentReader } from './session.ts'

/** For screens: a page that is missing or belongs to someone else looks the same. */
export async function readerPage(id: string): Promise<FullPage> {
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound()
  const [reader, full] = await Promise.all([currentReader(), fullPage(id)])
  if (!full || !reader || full.page.reader_id !== reader) notFound()
  return full
}
