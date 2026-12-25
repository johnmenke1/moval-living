import { and, asc, desc, eq, gt, gte, inArray, isNotNull, isNull, lte, or } from 'drizzle-orm'
import { db, business, deal, event, guestPost } from '@/db'
import { partnerBusinessCondition } from './partner-queries'
import {
  PARTNER_EVENT_WINDOW_DAYS,
  buildPartnerCards,
  type PartnerCard,
  type ShowcaseSpotlight,
} from './partner-showcase-cards'

/**
 * Loads what the home page's "Partner Events & Specials" section needs and returns its cards
 * (up to 8, soonest first). Returns an empty array when there is nothing to show, which hides the section.
 */
export async function getPartnerShowcaseCards(now: Date = new Date()): Promise<PartnerCard[]> {
  const partners = await db.query.business.findMany({
    where: partnerBusinessCondition(),
    columns: { id: true, slug: true, name: true, tier: true, logo: true, coverImage: true },
  })
  if (partners.length === 0) return []
  const ids = partners.map((p) => p.id)
  const windowEnd = new Date(now.getTime() + PARTNER_EVENT_WINDOW_DAYS * 86_400_000)

  const [events, deals] = await Promise.all([
    db.query.event.findMany({
      where: and(
        inArray(event.businessId, ids),
        isNull(event.archivedAt),
        gte(event.startsAt, now),
        lte(event.startsAt, windowEnd),
      ),
      orderBy: asc(event.startsAt),
      columns: { id: true, slug: true, businessId: true, title: true, startsAt: true, heroImageUrl: true, isFree: true, priceText: true, ticketUrl: true },
    }),
    db.query.deal.findMany({
      where: and(
        inArray(deal.businessId, ids),
        eq(deal.isActive, true),
        or(isNull(deal.startsAt), lte(deal.startsAt, now)),
        or(isNull(deal.expiresAt), gt(deal.expiresAt, now)),
      ),
      orderBy: [asc(deal.displayOrder), desc(deal.createdAt)],
    }),
  ])

  // Published spotlights linked to a partner, or to one of the events above.
  const eventIds = events.map((e) => e.id)
  const spotlights: ShowcaseSpotlight[] = await db.query.guestPost.findMany({
    where: and(
      eq(guestPost.status, 'published'),
      eq(guestPost.postType, 'SPOTLIGHT'),
      isNotNull(guestPost.publishedAt),
      or(inArray(guestPost.businessId, ids), eventIds.length ? inArray(guestPost.eventId, eventIds) : undefined),
    ),
    columns: { id: true, slug: true, businessId: true, eventId: true, title: true, excerpt: true, heroImageUrl: true, youtubeVideoId: true, publishedAt: true },
    orderBy: desc(guestPost.publishedAt),
  })

  return buildPartnerCards(
    {
      partners,
      events: events.map((e) => ({ ...e, businessId: e.businessId! })),
      deals,
      spotlights,
    },
    now,
  )
}
