import { NextRequest, NextResponse } from 'next/server'
import { and, asc, desc, eq, ilike, isNull } from 'drizzle-orm'
import { db, event, escapeLike } from '@/db'
import { auth } from '@/auth'

// GET /api/admin/events/lookup?businessId=&q= — find events to link a Business Spotlight to.
// With a businessId it lists that business's events (newest first, archived ones hidden); with q it
// matches the title. Admin only.
export async function GET(req: NextRequest) {
  const session = await auth()
  if (!session?.user?.id || session.user.role !== 'ADMIN') {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const q = (req.nextUrl.searchParams.get('q') ?? '').trim()
  const businessId = (req.nextUrl.searchParams.get('businessId') ?? '').trim()
  if (!q && !businessId) return NextResponse.json({ events: [] })

  const events = await db.query.event.findMany({
    where: and(
      isNull(event.archivedAt),
      businessId ? eq(event.businessId, businessId) : undefined,
      q ? ilike(event.title, `%${escapeLike(q)}%`) : undefined,
    ),
    columns: { id: true, title: true, slug: true, startsAt: true },
    orderBy: businessId ? desc(event.startsAt) : asc(event.title),
    limit: 20,
  })

  return NextResponse.json({ events })
}
