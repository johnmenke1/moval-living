/**
 * Partner Events & Specials loader and the partner-event query behind /events?partner=1,
 * against the throwaway database.
 */
import { beforeEach, describe, expect, it } from 'vitest'
import { and, asc, inArray, isNull } from 'drizzle-orm'
import { db, business, category, deal, event, guestPost } from '@/db'
import { getPartnerShowcaseCards } from '@/lib/partner-showcase'
import { partnerBusinessIds } from '@/lib/partner-queries'
import { resetDb } from './helpers'

const NOW = new Date()
const inDays = (n: number) => new Date(NOW.getTime() + n * 86_400_000)

async function seedBusinesses() {
  const [cat] = await db.insert(category).values({ name: 'Food', slug: 'food', icon: 'x' }).returning()
  const make = async (slug: string, over: Partial<typeof business.$inferInsert>) =>
    (
      await db
        .insert(business)
        .values({ slug, name: slug.toUpperCase(), description: 'd', categoryId: cat.id, address: '1 Main', zip: '92553', status: 'APPROVED', ...over })
        .returning()
    )[0]
  return {
    free: await make('free', { tier: 'FREE' }),
    featured: await make('featured', { tier: 'FEATURED' }),
    showcase: await make('showcase', { tier: 'SHOWCASE_PARTNER' }),
    expert: await make('expert', { tier: 'EXPERT_PARTNER', isExpertPartner: true }),
    flagged: await make('flagged', { tier: 'FREE', isExpertPartner: true }),
    pendingShowcase: await make('pending', { tier: 'SHOWCASE_PARTNER', status: 'PENDING' }),
  }
}

const mkEvent = (businessId: string, slug: string, startsAt: Date, over: Partial<typeof event.$inferInsert> = {}) =>
  db.insert(event).values({ slug, title: `Event ${slug}`, startsAt, source: 'ADMIN', businessId, ...over }).returning().then((r) => r[0])

beforeEach(async () => {
  await resetDb()
})

describe('partner events query (?partner=1)', () => {
  it('lists events hosted by approved Showcase and Expert Partners, and flagged Experts only', async () => {
    const b = await seedBusinesses()
    await mkEvent(b.free.id, 'free-ev', inDays(2))
    await mkEvent(b.featured.id, 'featured-ev', inDays(2))
    await mkEvent(b.showcase.id, 'showcase-ev', inDays(3))
    await mkEvent(b.expert.id, 'expert-ev', inDays(4))
    await mkEvent(b.flagged.id, 'flagged-ev', inDays(5))
    await mkEvent(b.pendingShowcase.id, 'pending-ev', inDays(6))
    await db.insert(event).values({ slug: 'no-biz', title: 'No business', startsAt: inDays(1), source: 'ADMIN' })
    await mkEvent(b.showcase.id, 'archived-ev', inDays(7), { archivedAt: new Date() })

    const rows = await db.query.event.findMany({
      where: and(isNull(event.archivedAt), inArray(event.businessId, partnerBusinessIds())),
      orderBy: asc(event.startsAt),
      columns: { slug: true },
    })
    expect(rows.map((r) => r.slug)).toEqual(['showcase-ev', 'expert-ev', 'flagged-ev'])
  })
})

describe('getPartnerShowcaseCards', () => {
  it('returns nothing when there are no partners (the section hides)', async () => {
    const b = await seedBusinesses()
    await db.delete(business).where(inArray(business.id, [b.showcase.id, b.expert.id, b.flagged.id, b.pendingShowcase.id]))
    expect(await getPartnerShowcaseCards()).toEqual([])
  })

  it('builds cards for partners only, soonest first, one per business', async () => {
    const b = await seedBusinesses()
    await mkEvent(b.free.id, 'free-ev', inDays(1))
    await mkEvent(b.featured.id, 'featured-ev', inDays(1))
    await mkEvent(b.pendingShowcase.id, 'pending-ev', inDays(1))
    await mkEvent(b.showcase.id, 'showcase-late', inDays(9))
    await mkEvent(b.showcase.id, 'showcase-soon', inDays(5))
    await mkEvent(b.expert.id, 'expert-ev', inDays(2), { priceText: '$15 at the door' })
    await mkEvent(b.showcase.id, 'showcase-far', inDays(30))

    const cards = await getPartnerShowcaseCards(NOW)
    expect(cards.map((c) => c.businessSlug)).toEqual(['expert', 'showcase'])
    expect(cards[0]).toMatchObject({ kind: 'event', title: 'Event expert-ev', feeOrOffer: '$15 at the door', detailsHref: '/events/expert-ev' })
    expect(cards[1]).toMatchObject({ kind: 'event', title: 'Event showcase-soon' })
  })

  it('falls back to a live deal, then a spotlight article, and skips a partner with neither', async () => {
    const b = await seedBusinesses()
    await db.insert(deal).values([
      { businessId: b.showcase.id, headline: '2 for 1 tacos', code: 'TACO2', expiresAt: inDays(4) },
      { businessId: b.showcase.id, headline: 'Expired deal', expiresAt: inDays(-1) },
    ])
    await db.insert(guestPost).values([
      { slug: 'sp-expert', postType: 'SPOTLIGHT', title: 'Meet the expert', excerpt: 'x', body: 'b', status: 'published', publishedAt: inDays(-3), businessId: b.expert.id, youtubeVideoId: 'dQw4w9WgXcQ' },
      { slug: 'sp-draft', postType: 'SPOTLIGHT', title: 'Draft', excerpt: 'x', body: 'b', status: 'draft', businessId: b.flagged.id },
    ])

    const cards = await getPartnerShowcaseCards(NOW)
    expect(cards.map((c) => c.businessSlug)).toEqual(['showcase', 'expert'])
    expect(cards[0]).toMatchObject({ kind: 'deal', title: '2 for 1 tacos', feeOrOffer: 'Use code TACO2', detailsHref: expect.stringContaining('/business/showcase#deal-') })
    expect(cards[1]).toMatchObject({ kind: 'article', title: 'Meet the expert', hasVideo: true, watchHref: '/spotlights/sp-expert' })
  })

  it('attaches the spotlight linked to the event, with its video thumbnail and Watch link', async () => {
    const b = await seedBusinesses()
    const ev = await mkEvent(b.showcase.id, 'taco-tuesday', inDays(3))
    await db.insert(guestPost).values({
      slug: 'taco-spot', postType: 'SPOTLIGHT', title: 'Taco Tuesday spotlight', excerpt: 'x', body: 'b',
      status: 'published', publishedAt: inDays(-1), eventId: ev.id, youtubeVideoId: 'AbCdEfGhIjK',
    })
    const [card] = await getPartnerShowcaseCards(NOW)
    expect(card.imageUrl).toBe('https://i.ytimg.com/vi/AbCdEfGhIjK/hqdefault.jpg')
    expect(card.watchHref).toBe('/spotlights/taco-spot')
  })

  it('caps the section at 8 cards', async () => {
    const [cat] = await db.insert(category).values({ name: 'Food', slug: 'food', icon: 'x' }).returning()
    for (let i = 0; i < 11; i++) {
      const [biz] = await db
        .insert(business)
        .values({ slug: `p${i}`, name: `P${i}`, description: 'd', categoryId: cat.id, address: '1 Main', zip: '92553', status: 'APPROVED', tier: 'SHOWCASE_PARTNER' })
        .returning()
      await mkEvent(biz.id, `ev${i}`, inDays(1 + i))
    }
    expect(await getPartnerShowcaseCards(NOW)).toHaveLength(8)
  })
})
