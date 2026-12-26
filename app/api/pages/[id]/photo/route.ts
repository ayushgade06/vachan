import { ApiError } from '@/lib/errors'
import { load, send } from '@/lib/files'
import { ownPage } from '@/lib/pages'
import { route } from '@/lib/route'

export const GET = route(async (req, { id }) => {
  const { page } = await ownPage(id)
  if (!page.image_key) throw new ApiError(404, 'not_found', 'This page has no photo.')
  return send(req, await load(page.image_key), page.image_type!, { 'Cache-Control': 'private, max-age=3600', 'Content-Security-Policy': "default-src 'none'; sandbox" })
})
