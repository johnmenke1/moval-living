import { and, desc, eq, inArray, isNotNull } from 'drizzle-orm'
import { db, guestPost } from '@/db'

/**
 * Business Spotlights are GuestPosts with postType SPOTLIGHT: a short article, usually with a
 * YouTube video. An admin can link one to the business it is about (businessId) and the event it
 * promotes (eventId). Linked spotlights show on the event page, the business page and, for partner
 * businesses, on the home page's Partner Events & Specials cards.
 */
export type LinkedSpotlight = {
  id: string
  slug: string
  title: string
  excerpt: string
  heroImageUrl: string | null
  youtubeVideoId: string | null
  publishedAt: Date | null
  businessId: string | null
  eventId: string | null
}

const SPOTLIGHT_COLUMNS = {
  id: true,
  slug: true,
  title: true,
  excerpt: true,
  heroImageUrl: true,
  youtubeVideoId: true,
  publishedAt: true,
  businessId: true,
  eventId: true,
} as const

const YOUTUBE_ID = /^[A-Za-z0-9_-]{6,20}$/

/** A YouTube video id, or null when the stored value is not a plausible id (never used to build a URL). */
export function safeYoutubeId(id: string | null | undefined): string | null {
  const v = (id ?? '').trim()
  return YOUTUBE_ID.test(v) ? v : null
}

export function youtubeThumbnailUrl(id: string | null | undefined): string | null {
  const v = safeYoutubeId(id)
  return v ? `https://i.ytimg.com/vi/${v}/hqdefault.jpg` : null
}

export function youtubeWatchUrl(id: string | null | undefined): string | null {
  const v = safeYoutubeId(id)
  return v ? `https://www.youtube.com/watch?v=${v}` : null
}

/** Where a spotlight lives on the site. */
export const spotlightPath = (slug: string) => `/spotlights/${slug}`

const publishedSpotlight = () =>
  and(
    eq(guestPost.status, 'published'),
    eq(guestPost.postType, 'SPOTLIGHT'),
    isNotNull(guestPost.publishedAt),
  )

/** Published spotlights linked to a business, newest first. */
export async function getBusinessSpotlights(businessId: string, limit = 3): Promise<LinkedSpotlight[]> {
  return db.query.guestPost.findMany({
    where: and(publishedSpotlight(), eq(guestPost.businessId, businessId)),
    columns: SPOTLIGHT_COLUMNS,
    orderBy: desc(guestPost.publishedAt),
    limit,
  })
}

/** The newest published spotlight linked to an event, or null. */
export async function getEventSpotlight(eventId: string): Promise<LinkedSpotlight | null> {
  const row = await db.query.guestPost.findFirst({
    where: and(publishedSpotlight(), eq(guestPost.eventId, eventId)),
    columns: SPOTLIGHT_COLUMNS,
    orderBy: desc(guestPost.publishedAt),
  })
  return row ?? null
}

/** Published spotlights for many businesses at once (home page), newest first. */
export async function getSpotlightsForBusinesses(businessIds: string[]): Promise<LinkedSpotlight[]> {
  if (businessIds.length === 0) return []
  return db.query.guestPost.findMany({
    where: and(publishedSpotlight(), inArray(guestPost.businessId, businessIds)),
    columns: SPOTLIGHT_COLUMNS,
    orderBy: desc(guestPost.publishedAt),
  })
}
