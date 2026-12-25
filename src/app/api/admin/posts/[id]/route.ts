import { NextResponse } from 'next/server'
import { auth } from '@/auth'
import { eq } from 'drizzle-orm'
import { db, guestPost, requireRow } from '@/db'
import { revalidatePostData } from '@/lib/revalidate'
import {
  guestPostUpdateSchema,
  updateGuestPost,
  validateSpotlightLinks,
} from '@/lib/guest-content'

type Ctx = { params: Promise<{ id: string }> }

// PATCH /api/admin/posts/[id] — update content fields (NOT status)
export async function PATCH(req: Request, { params }: Ctx) {
  const session = await auth()
  if (!session?.user?.id || session.user.role !== 'ADMIN') {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const { id } = await params

  let body: unknown
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const parsed = guestPostUpdateSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid fields', details: parsed.error.flatten() },
      { status: 400 }
    )
  }

  const linkError = await validateSpotlightLinks(parsed.data)
  if (linkError) return NextResponse.json({ error: linkError }, { status: 400 })

  try {
    const post = await updateGuestPost(id, parsed.data)
    // Bust homepage + sitemap caches so any change to a published post
    // shows up immediately. Detail pages are force-dynamic, so they
    // re-render on the next request without explicit invalidation.
    revalidatePostData()
    return NextResponse.json(post)
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    return NextResponse.json({ error: message }, { status: 400 })
  }
}

// DELETE /api/admin/posts/[id] — hard-delete a post (admin only)
export async function DELETE(_req: Request, { params }: Ctx) {
  const session = await auth()
  if (!session?.user?.id || session.user.role !== 'ADMIN') {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const { id } = await params
  requireRow(await db.delete(guestPost).where(eq(guestPost.id, id)).returning({ id: guestPost.id }), 'Post not found')
  // ISR cache bust — see src/lib/revalidate.ts for the path map.
  revalidatePostData()
  return NextResponse.json({ ok: true })
}