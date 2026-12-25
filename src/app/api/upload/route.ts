import { NextResponse } from 'next/server'
import { auth } from '@/auth'
import { eq, sql } from 'drizzle-orm'
import { db, business as businessTable } from '@/db'
import { canManageBusiness } from '@/lib/business-mutations'
import { isPaidTier } from '@/lib/tiers'
import { put } from '@/lib/storage'

export async function POST(request: Request) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const formData = await request.formData()
    const file = formData.get('file') as File | null
    const businessId = formData.get('businessId') as string | null
    const type = formData.get('type') as string | null // 'logo' | 'cover' | 'photo' | 'deal'

    if (!file || !businessId || !type) {
      return NextResponse.json(
        { error: 'Missing file, businessId, or type' },
        { status: 400 }
      )
    }

    if (!['logo', 'cover', 'photo', 'deal'].includes(type)) {
      return NextResponse.json({ error: 'Invalid type' }, { status: 400 })
    }

    // Max 10MB per image
    const MAX_SIZE = 10 * 1024 * 1024
    if (file.size > MAX_SIZE) {
      return NextResponse.json({ error: 'File too large (max 10MB)' }, { status: 400 })
    }

    // Allowed MIME types
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']
    if (!allowed.includes(file.type)) {
      return NextResponse.json({ error: 'Invalid file type' }, { status: 400 })
    }

    // Fetch business and verify ownership
    const business = await db.query.business.findFirst({
      where: eq(businessTable.id, businessId),
      columns: { id: true, ownerId: true, tier: true, photos: true },
    })

    if (!business) {
      return NextResponse.json({ error: 'Business not found' }, { status: 404 })
    }

    const actor = { userId: session.user.id, role: session.user.role }
    if (!canManageBusiness(actor, business.ownerId)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    // Tier-gated upload limits
    // Featured and every tier above it (Showcase Partner, Expert Partner) get the gallery.
    const isFeatured = isPaidTier(business.tier)
    const isLogo = type === 'logo'
    const isCover = type === 'cover'
    const isPhoto = type === 'photo'
    const isDeal = type === 'deal'

    if (isPhoto && !isFeatured) {
      return NextResponse.json(
        { error: 'Photo gallery is available for Featured, Showcase Partner and Expert Partner businesses' },
        { status: 403 }
      )
    }

    if (isPhoto && business.photos.length >= 10) {
      return NextResponse.json(
        { error: 'Photo limit reached (10 photos per listing)' },
        { status: 403 }
      )
    }

    // Deal images: no tier gate (every business can have a deal image)
    // and no count gate (a business can have N deals, each with its
    // own image). Path is businesses/{businessId}/deals/{filename} so
    // deals imagery is partitioned and easy to audit / bulk-delete later.
    if (isDeal) {
      // Generate a stable blob filename: businesses/{businessId}/deals/{filename}
      // Strip any path traversal attempts from the original filename
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_')
      const blobPath = `businesses/${businessId}/deals/${safeName}`

      const blob = await put(blobPath, file.stream(), {
        access: 'public',
        contentType: file.type,
      })

      // No DB write here — caller wires the returned URL onto a Deal
      // row via POST /api/deals or PATCH /api/deals/[id]. This keeps
      // upload idempotent and lets the user cancel the form without
      // leaving a dangling DB row (the blob stays in Vercel, which is
      // cheap; documented in the plan).
      return NextResponse.json({ url: blob.url, type })
    }

    // Generate a stable blob filename: businesses/{businessId}/{type}/{filename}
    // Strip any path traversal attempts from the original filename
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_')
    const blobPath = `businesses/${businessId}/${type}/${safeName}`

    const blob = await put(blobPath, file.stream(), {
      access: 'public',
      contentType: file.type,
    })

    // Update the appropriate field on the Business record
    if (isLogo) {
      await db.update(businessTable).set({ logo: blob.url }).where(eq(businessTable.id, businessId))
    } else if (isCover) {
      await db.update(businessTable).set({ coverImage: blob.url }).where(eq(businessTable.id, businessId))
    } else if (isPhoto) {
      await db
        .update(businessTable)
        .set({ photos: sql`array_append(${businessTable.photos}, ${blob.url})` })
        .where(eq(businessTable.id, businessId))
    }

    return NextResponse.json({ url: blob.url, type })
  } catch (error) {
    console.error('[POST /api/upload]', error)
    return NextResponse.json({ error: 'Upload failed' }, { status: 500 })
  }
}

// DELETE: remove a specific photo URL from the gallery
export async function DELETE(request: Request) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { searchParams } = new URL(request.url)
    const businessId = searchParams.get('businessId')
    const photoUrl = searchParams.get('url')

    if (!businessId || !photoUrl) {
      return NextResponse.json({ error: 'Missing businessId or url' }, { status: 400 })
    }

    const business = await db.query.business.findFirst({
      where: eq(businessTable.id, businessId),
      columns: { id: true, ownerId: true, photos: true },
    })

    if (!business) {
      return NextResponse.json({ error: 'Business not found' }, { status: 404 })
    }

    const actor = { userId: session.user.id, role: session.user.role }
    if (!canManageBusiness(actor, business.ownerId)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    // Remove the photo URL from the array
    const updated = business.photos.filter((p) => p !== photoUrl)
    await db.update(businessTable).set({ photos: updated }).where(eq(businessTable.id, businessId))

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('[DELETE /api/upload]', error)
    return NextResponse.json({ error: 'Delete failed' }, { status: 500 })
  }
}
