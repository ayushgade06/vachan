import { ApiError } from '@/lib/errors'
import { load, send } from '@/lib/files'
import { publication } from '@/lib/listen'
import { route } from '@/lib/route'

export const GET = route(async (req, { publicId }) => {
  const p = await publication(publicId)
  if (!p) throw new ApiError(404, 'not_found', 'This page is no longer shared.')
  return send(req, await load(p.epub_key), 'application/epub+zip', { 'Content-Disposition': `attachment; filename="vachan.epub"; filename*=UTF-8''${encodeURIComponent(p.title.replace(/[/\\:*?"<>|]/g, ' '))}.epub` })
})
