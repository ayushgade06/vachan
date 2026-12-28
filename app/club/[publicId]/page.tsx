import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Club } from '@/components/Club'
import { Mast } from '@/components/Mast'
import { clubView, findClub } from '@/lib/clubs'
import { nameOf } from '@/lib/people'
import { currentReader } from '@/lib/session'
import { uiLanguage } from '@/lib/ui'

type Props = { params: Promise<{ publicId: string }>; searchParams: Promise<{ join?: string }> }
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const club = await findClub((await params).publicId, null)
  return { title: club?.name ?? 'Vachan', description: club ? `${club.title}: a book read aloud together, for someone who can’t see.` : undefined, robots: { index: false }, referrer: 'no-referrer' } // the address can hold the invitation
}

export default async function Page({ params, searchParams }: Props) {
  const [{ publicId }, { join }, reader, ui] = await Promise.all([params, searchParams, currentReader(), uiLanguage()])
  const [club, name] = await Promise.all([findClub(publicId, reader), nameOf(reader)])
  if (!club) notFound()
  const view = await clubView(club, reader)
  return <><Mast ui={ui} /><Club initial={view} invite={typeof join === 'string' ? join : null} name={name} /></>
}
