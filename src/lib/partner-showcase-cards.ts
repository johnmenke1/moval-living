/**
 * Cards for the home page's "Partner Events & Specials" section.
 *
 * One card per Showcase or Expert Partner, showing the first of:
 *   1. their next event in the coming 14 days,
 *   2. else an active deal,
 *   3. else their newest Business Spotlight article.
 * A partner with none of the three has no card. Cards are sorted soonest first and capped at 8.
 *
 * This file is pure (no database): the loader in partner-showcase.ts fetches the rows and this
 * decides what to show, so the rules can be tested on their own.
 */
import { safeYoutubeId, spotlightPath, youtubeThumbnailUrl } from './spotlights'

export const PARTNER_CARD_LIMIT = 8
export const PARTNER_EVENT_WINDOW_DAYS = 14

export type ShowcasePartner = {
  id: string
  slug: string
  name: string
  tier: string
  logo: string | null
  coverImage: string | null
}

export type ShowcaseEvent = {
  id: string
  slug: string
  businessId: string
  title: string
  startsAt: Date
  heroImageUrl: string | null
  isFree: boolean
  priceText: string | null
  ticketUrl: string | null
}

export type ShowcaseDeal = {
  id: string
  businessId: string
  headline: string
  description: string | null
  code: string | null
  imageUrl: string | null
  startsAt: Date | null
  expiresAt: Date | null
  displayOrder: number
  isActive: boolean
  createdAt: Date
}

export type ShowcaseSpotlight = {
  id: string
  slug: string
  businessId: string | null
  eventId: string | null
  title: string
  excerpt: string
  heroImageUrl: string | null
  youtubeVideoId: string | null
  publishedAt: Date | null
}

export type PartnerCard = {
  key: string
  kind: 'event' | 'deal' | 'article'
  businessName: string
  businessSlug: string
  /** Video thumbnail, else the best picture for the card. */
  imageUrl: string | null
  hasVideo: boolean
  title: string
  /** Event start (ISO). Set for events only. */
  startsAt: string | null
  /** Deal expiry (ISO). Set for deals that expire. */
  endsAt: string | null
  /** Event fee ("$15 at the door", "Free"), or the deal's offer details. Null when there is nothing to say. */
  feeOrOffer: string | null
  watchHref: string | null
  detailsHref: string
}

export type PartnerData = {
  partners: ShowcasePartner[]
  events: ShowcaseEvent[]
  deals: ShowcaseDeal[]
  spotlights: ShowcaseSpotlight[]
}

const DAY = 86_400_000

const dealIsLive = (d: ShowcaseDeal, now: Date) =>
  d.isActive &&
  (d.startsAt === null || d.startsAt.getTime() <= now.getTime()) &&
  (d.expiresAt === null || d.expiresAt.getTime() > now.getTime())

const byDisplayOrder = (a: ShowcaseDeal, b: ShowcaseDeal) =>
  a.displayOrder - b.displayOrder || b.createdAt.getTime() - a.createdAt.getTime()

const byNewest = (a: ShowcaseSpotlight, b: ShowcaseSpotlight) =>
  (b.publishedAt?.getTime() ?? 0) - (a.publishedAt?.getTime() ?? 0)

export function buildPartnerCards(data: PartnerData, now: Date = new Date(), limit: number = PARTNER_CARD_LIMIT): PartnerCard[] {
  const windowEnd = now.getTime() + PARTNER_EVENT_WINDOW_DAYS * DAY
  const ranked: { card: PartnerCard; sortTime: number; tie: string }[] = []

  for (const p of data.partners) {
    const ownSpotlights = data.spotlights.filter((s) => s.businessId === p.id).sort(byNewest)

    const nextEvent = data.events
      .filter((e) => e.businessId === p.id && e.startsAt.getTime() >= now.getTime() && e.startsAt.getTime() <= windowEnd)
      .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime())[0]

    const liveDeal = data.deals.filter((d) => d.businessId === p.id && dealIsLive(d, now)).sort(byDisplayOrder)[0]

    const base = { businessName: p.name, businessSlug: p.slug }

    if (nextEvent) {
      // The spotlight made for this event wins; otherwise the business's newest spotlight.
      const sp = data.spotlights.filter((s) => s.eventId === nextEvent.id).sort(byNewest)[0] ?? ownSpotlights[0]
      const video = sp ? safeYoutubeId(sp.youtubeVideoId) : null
      ranked.push({
        sortTime: nextEvent.startsAt.getTime(),
        tie: p.name,
        card: {
          ...base,
          key: `event:${nextEvent.id}`,
          kind: 'event',
          imageUrl: (video && youtubeThumbnailUrl(video)) || nextEvent.heroImageUrl || p.coverImage || p.logo,
          hasVideo: Boolean(video),
          title: nextEvent.title,
          startsAt: nextEvent.startsAt.toISOString(),
          endsAt: null,
          feeOrOffer: nextEvent.priceText?.trim() || (nextEvent.isFree ? 'Free' : null),
          watchHref: video && sp ? spotlightPath(sp.slug) : null,
          detailsHref: `/events/${nextEvent.slug}`,
        },
      })
      continue
    }

    if (liveDeal) {
      const sp = ownSpotlights[0]
      const video = sp ? safeYoutubeId(sp.youtubeVideoId) : null
      ranked.push({
        // A deal sorts by when it ends; an open-ended deal goes after every dated one.
        sortTime: liveDeal.expiresAt ? liveDeal.expiresAt.getTime() : Number.MAX_SAFE_INTEGER - 1,
        tie: p.name,
        card: {
          ...base,
          key: `deal:${liveDeal.id}`,
          kind: 'deal',
          imageUrl: (video && youtubeThumbnailUrl(video)) || liveDeal.imageUrl || p.coverImage || p.logo,
          hasVideo: Boolean(video),
          title: liveDeal.headline,
          startsAt: null,
          endsAt: liveDeal.expiresAt ? liveDeal.expiresAt.toISOString() : null,
          feeOrOffer: liveDeal.code ? `Use code ${liveDeal.code}` : liveDeal.description?.trim() || null,
          watchHref: video && sp ? spotlightPath(sp.slug) : null,
          detailsHref: `/business/${p.slug}#deal-${liveDeal.id}`,
        },
      })
      continue
    }

    const article = ownSpotlights[0]
    if (article) {
      const video = safeYoutubeId(article.youtubeVideoId)
      ranked.push({
        sortTime: Number.MAX_SAFE_INTEGER,
        tie: String(Number.MAX_SAFE_INTEGER - (article.publishedAt?.getTime() ?? 0)).padStart(20, '0'),
        card: {
          ...base,
          key: `article:${article.id}`,
          kind: 'article',
          imageUrl: (video && youtubeThumbnailUrl(video)) || article.heroImageUrl || p.coverImage || p.logo,
          hasVideo: Boolean(video),
          title: article.title,
          startsAt: null,
          endsAt: null,
          feeOrOffer: null,
          watchHref: video ? spotlightPath(article.slug) : null,
          detailsHref: spotlightPath(article.slug),
        },
      })
    }
  }

  return ranked
    .sort((a, b) => a.sortTime - b.sortTime || a.tie.localeCompare(b.tie))
    .slice(0, limit)
    .map((r) => r.card)
}
