import { NextResponse } from 'next/server'
import { auth } from '@/auth'
import {
  createGuestPost,
  guestPostCreateSchema,
  uniquePostSlug,
  checkPostCadence,
  validateSpotlightLinks,
} from '@/lib/guest-content'
import { listGuestPosts } from '@/lib/guest-content'
import { revalidatePostData } from '@/lib/revalidate'

// GET /api/admin/posts — list posts (optionally filtered by status)
export async function GET(req: Request) {
  const session = await auth()
  if (!session?.user?.id || session.user.role !== 'ADMIN') {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const url = new URL(req.url)
  const status = url.searchParams.get('status') ?? undefined
  const posts = await listGuestPosts({ status })
  return NextResponse.json(posts)
}

// POST /api/admin/posts — create a new guest post (status: draft)
export async function POST(req: Request) {
  const session = await auth()
  if (!session?.user?.id || session.user.role !== 'ADMIN') {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  let body: unknown
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const parsed = guestPostCreateSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid fields', details: parsed.error.flatten() },
      { status: 400 }
    )
  }

  const linkError = await validateSpotlightLinks(parsed.data)
  if (linkError) return NextResponse.json({ error: linkError }, { status: 400 })

  const slug = await uniquePostSlug(parsed.data.slug || parsed.data.title)

  try {
    const post = await createGuestPost({ ...parsed.data, slug })
    return NextResponse.json(post, { status: 201 })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown error'
  // ISR cache bust — see src/lib/revalidate.ts for the path map.
    revalidatePostData()
    return NextResponse.json({ error: message }, { status: 400 })
  }
}