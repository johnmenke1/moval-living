import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { auth } from '@/auth'
import { eq } from 'drizzle-orm'
import { db, business, event as eventTable, venue, requireRow } from '@/db'
import { revalidateEventData } from '@/lib/revalidate'
import { cleanPriceText } from '@/lib/event-price'

// Event metadata that admins can edit. Slug, source fields, and id are immutable.
// Keep enum values in sync with src/db/schema.ts.
const eventCategoryEnum = z.enum([
  'HS_SPORTS',
  'COLLEGE_SPORTS',
  'LEAGUE_SPORTS',
  'POLITICAL',
  'MUSIC',
  'ARTS',
  'EDUCATIONAL',
  'FUNDRAISERS',
  'COMMUNITY',
  'FAMILY',
  'FOOD_DRINK',
  'HOLIDAY_CELEBRATIONS',
])

const venueTagEnum = z.enum([
  'FOX_RIVERSIDE',
  'RIVERSIDE_MUNICIPAL_AUDITORIUM',
  'RIVERSIDE_CONVENTION_CENTER',
  'UCR',
  'CBU',
  'RIVERSIDE_ART_MUSEUM',
  'RIVERSIDE_METROPOLITAN_MUSEUM',
  'REDLANDS_BOWL',
  'REDLANDS_THEATER_FESTIVAL',
  'MOVAL_HIGH_SCHOOL',
  'OTHER',
])

const eventTierEnum = z.enum(['STANDARD', 'HONORABLE_MENTION', 'HERO'])

const schema = z
  .object({
    title: z.string().trim().min(1, 'Title is required').max(200),
    description: z.string().trim().max(20000).nullable(),
    startsAt: z.string().datetime({ message: 'Invalid start date' }),
    endsAt: z.string().datetime({ message: 'Invalid end date' }).nullable(),
    isFree: z.boolean(),
    esEnEspanol: z.boolean(),
    ticketUrl: z
      .string()
      .trim()
      .max(2000)
      .nullable()
      .refine(
        (v) => !v || /^https?:\/\/.+/.test(v),
        'Must be a valid http(s) URL'
      ),
    tier: eventTierEnum,
    // Free-text fee ("$15 at the door"). Null or empty clears it.
    priceText: z.string().max(200).nullable().optional(),
    venueName: z.string().trim().max(200).nullable(),
    // FK into the canonical Venue table. Null = no link. When set, we
    // also overwrite venueName/address/city/state/zip with the Venue's
    // canonical values (so admin can't create a mismatch).
    venueId: z.string().trim().max(50).nullable().optional(),
    venueTag: venueTagEnum,
    category: eventCategoryEnum.nullable(),
    address: z.string().trim().max(300).nullable(),
    city: z.string().trim().max(100).nullable(),
    state: z
      .string()
      .trim()
      .max(2)
      .nullable()
      .refine(
        (v) => !v || /^[A-Za-z]{2}$/.test(v),
        'State must be 2 letters (e.g. CA)'
      ),
    zip: z
      .string()
      .trim()
      .max(10)
      .nullable()
      .refine(
        (v) => !v || /^\d{5}(-\d{4})?$/.test(v),
        'ZIP must be 5 or 9 digits'
      ),
    heroImageUrl: z.string().trim().max(2000).nullable(),
        // Optional Share URL — when set, the public events listing uses this as
    // the primary click target instead of event.sourceUrl (the provenance URL
    // from where the event info was originally scraped). Accepts either a full
    // URL (https://moval.gov/parks-comm-svc/event-day-of-service.html) or a
    // path slug (community-day-of-service) — admin's choice. Empty string
    // treated as null. No format regex because valid share URLs span full
    // https:// targets, relative paths, and plain slugs. The public events
    // page uses this as-is.
    shareUrl: z.string().trim().max(2000).nullable(),
    // Optional link to a Business. null = unlink. Empty string treated as null.
    businessId: z.string().trim().min(1).max(50).nullable(),
  })
  .refine(
    (d) => !d.endsAt || new Date(d.endsAt) > new Date(d.startsAt),
    { message: 'End must be after start', path: ['endsAt'] }
  )

export async function PATCH(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    if (session.user.role !== 'ADMIN') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const { id } = await ctx.params
    const body = await req.json()
    const parsed = schema.safeParse(body)

    if (!parsed.success) {
      const flat = parsed.error.flatten()
      return NextResponse.json(
        { error: 'Validation failed', fields: flat.fieldErrors },
        { status: 400 }
      )
    }

    const existing = await db.query.event.findFirst({
      where: eq(eventTable.id, id),
      columns: { id: true },
    })
    if (!existing) {
      return NextResponse.json({ error: 'Event not found' }, { status: 404 })
    }

    const data = parsed.data

    // Verify the linked business exists + is APPROVED. If invalid, we want
    // a clean 400 (not a foreign-key 500).
    if (data.businessId) {
      const biz = await db.query.business.findFirst({
        where: eq(business.id, data.businessId),
        columns: { id: true, status: true },
      })
      if (!biz) {
        return NextResponse.json(
          { error: 'Linked business not found', fields: { businessId: ['Business does not exist'] } },
          { status: 400 }
        )
      }
      if (biz.status !== 'APPROVED') {
        return NextResponse.json(
          { error: 'Linked business is not approved', fields: { businessId: ['Business must be APPROVED to be linked'] } },
          { status: 400 }
        )
      }
    }

    // shareUrl has no uniqueness constraint — multiple events can legitimately
    // link to the same upstream URL (e.g. all events scraped from one source
    // post). Normalize empty string → null before write.
    const normalizedShareUrl = data.shareUrl?.trim() ? data.shareUrl.trim() : null

    const updated = requireRow(
      await db
        .update(eventTable)
        .set({
        title: data.title,
        description: data.description,
        startsAt: new Date(data.startsAt),
        endsAt: data.endsAt ? new Date(data.endsAt) : null,
        isFree: data.isFree,
        esEnEspanol: data.esEnEspanol,
        ticketUrl: data.ticketUrl,
        ...(data.priceText !== undefined ? { priceText: cleanPriceText(data.priceText) } : {}),
        tier: data.tier,
        // Resolve venue fields. Three cases:
        //   1. data.venueId undefined (omitted) — leave as admin typed
        //   2. data.venueId null (explicit unlink) — set venueId to null
        //   3. data.venueId string — overwrite venueName/address/city/state/zip
        //      with the canonical Venue values (no mismatch allowed)
        ...(await (async () => {
          if (data.venueId === undefined) return {}
          if (data.venueId === null) return { venueId: null }
          const v = await db.query.venue.findFirst({ where: eq(venue.id, data.venueId) })
          if (!v) return { venueId: null }
          return {
            venueId: v.id,
            venueName: v.name,
            address: v.address,
            city: v.city,
            state: v.state,
            zip: v.zip,
          }
        })()),
        venueName: data.venueName,
        venueTag: data.venueTag,
        category: data.category,
        address: data.address,
        city: data.city,
        state: data.state,
        zip: data.zip,
        heroImageUrl: data.heroImageUrl,
        shareUrl: normalizedShareUrl,
        businessId: data.businessId || null,
        // If businessId is set, verify the business exists + is APPROVED.
        // If invalid, the FK constraint will reject — but we want a clean
        // 400 instead of a foreign-key 500.
        })
        .where(eq(eventTable.id, id))
        .returning({
          id: eventTable.id,
          slug: eventTable.slug,
          title: eventTable.title,
          updatedAt: eventTable.updatedAt,
        }),
      'Event not found'
    )

    return NextResponse.json({ ok: true, event: updated })
  } catch (err) {
    console.error('[admin/events/[id] PATCH] error', err)
  // ISR cache bust — see src/lib/revalidate.ts for the path map.
    revalidateEventData()
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Save failed' },
      { status: 500 }
    )
  }
}
