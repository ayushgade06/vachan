import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ClubBook } from '@/components/ClubBook'
import { Mast } from '@/components/Mast'
import { clubView, findClub } from '@/lib/clubs'
import { forPlayer, publication } from '@/lib/listen'
import { canTalk } from '@/lib/sarvam'
import { currentReader } from '@/lib/session'
import { uiLanguage, words } from '@/lib/ui'

type Props = { params: Promise<{ publicId: string }>; searchParams: Promise<{ from?: string }> }
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const club = await findClub((await params).publicId, null)
  return { title: club ? `${club.title}, ${club.name}` : 'Vachan', robots: { index: false } }
}
export const viewport = { themeColor: '#000000' }

export default async function Page({ params, searchParams }: Props) {
  const [{ publicId }, { from }, reader, ui, t] = await Promise.all([params, searchParams, currentReader(), uiLanguage(), words()])
  const club = await findClub(publicId, reader)
  if (!club || club.classroom) notFound()
  const { pages, member } = await clubView(club, reader)
  const books = await Promise.all(pages.map((p) => (p.publicId ? publication(p.publicId) : null)))
  const slots = pages.map((p, i) => ({ id: p.id, n: p.n, first: p.first, page: books[i] && { ...forPlayer(books[i]), next: null, previous: null } }))
  return (
    <>
      <Mast ui={ui} listen />
      {books.some(Boolean) ? <ClubBook club={{ id: club.public_id, name: club.name, title: club.title, language: club.language, example: club.example }} slots={slots} from={Number(from) || 1} ui={ui} talk={canTalk()} member={member} />
        : <main className="listen" id="main"><h1>{club.name}</h1><p>{t['club.nothingYet']}</p><Link className="btn solid" href={`/club/${publicId}`}>{t['club.pages']}</Link></main>}
    </>
  )
}
