import { describe, expect, it } from 'vitest'
import {
  buildPartnerCards,
  type ShowcaseDeal,
  type ShowcaseEvent,
  type ShowcasePartner,
  type ShowcaseSpotlight,
} from './partner-showcase-cards'

const NOW = new Date('2026-12-25T18:00:00Z')
const days = (n: number) => new Date(NOW.getTime() + n * 86_400_000)

const partner = (id: string, over: Partial<ShowcasePartner> = {}): ShowcasePartner => ({
  id, slug: `slug-${id}`, name: `Biz ${id}`, tier: 'SHOWCASE_PARTNER', logo: null, coverImage: `https://img/cover-${id}.jpg`, ...over,
})
const evt = (id: string, businessId: string, startsAt: Date, over: Partial<ShowcaseEvent> = {}): ShowcaseEvent => ({
  id, slug: `ev-${id}`, businessId, title: `Event ${id}`, startsAt, heroImageUrl: null, isFree: false, priceText: null, ticketUrl: null, ...over,
})
const dl = (id: string, businessId: string, over: Partial<ShowcaseDeal> = {}): ShowcaseDeal => ({
  id, businessId, headline: `Deal ${id}`, description: null, code: null, imageUrl: null, startsAt: null, expiresAt: null,
  displayOrder: 0, isActive: true, createdAt: days(-5), ...over,
})
const sp = (id: string, over: Partial<ShowcaseSpotlight> = {}): ShowcaseSpotlight => ({
  id, slug: `sp-${id}`, businessId: null, eventId: null, title: `Spotlight ${id}`, excerpt: 'x', heroImageUrl: null,
  youtubeVideoId: null, publishedAt: days(-10), ...over,
})
const none = { events: [] as ShowcaseEvent[], deals: [] as ShowcaseDeal[], spotlights: [] as ShowcaseSpotlight[] }

describe('which item a card shows', () => {
  it('shows the next event inside 14 days', () => {
    const cards = buildPartnerCards(
      { ...none, partners: [partner('a')], events: [evt('late', 'a', days(10)), evt('soon', 'a', days(3))] },
      NOW,
    )
    expect(cards).toHaveLength(1)
    expect(cards[0]).toMatchObject({ kind: 'event', title: 'Event soon', detailsHref: '/events/ev-soon', startsAt: days(3).toISOString() })
  })

  it('ignores an event past 14 days, or already started, and falls to the deal', () => {
    const cards = buildPartnerCards(
      { ...none, partners: [partner('a')], events: [evt('far', 'a', days(15)), evt('past', 'a', days(-1))], deals: [dl('d1', 'a')] },
      NOW,
    )
    expect(cards[0]).toMatchObject({ kind: 'deal', title: 'Deal d1', detailsHref: '/business/slug-a#deal-d1' })
  })

  it('takes the day-14 boundary as inside the window', () => {
    const cards = buildPartnerCards({ ...none, partners: [partner('a')], events: [evt('edge', 'a', days(14))] }, NOW)
    expect(cards[0]?.kind).toBe('event')
  })

  it('skips inactive, not-yet-started and expired deals', () => {
    const cards = buildPartnerCards(
      {
        ...none,
        partners: [partner('a')],
        deals: [
          dl('off', 'a', { isActive: false }),
          dl('future', 'a', { startsAt: days(2) }),
          dl('expired', 'a', { expiresAt: days(-1) }),
        ],
      },
      NOW,
    )
    expect(cards).toEqual([])
  })

  it('falls back to the newest spotlight article when there is no event or deal', () => {
    const cards = buildPartnerCards(
      { ...none, partners: [partner('a')], spotlights: [sp('old', { businessId: 'a', publishedAt: days(-30) }), sp('new', { businessId: 'a', publishedAt: days(-2) })] },
      NOW,
    )
    expect(cards[0]).toMatchObject({ kind: 'article', title: 'Spotlight new', detailsHref: '/spotlights/sp-new', watchHref: null })
  })

  it('gives a partner with nothing to show no card', () => {
    expect(buildPartnerCards({ ...none, partners: [partner('a')] }, NOW)).toEqual([])
    expect(buildPartnerCards({ ...none, partners: [] }, NOW)).toEqual([])
  })

  it('only uses a partner\'s own items', () => {
    const cards = buildPartnerCards({ ...none, partners: [partner('a')], events: [evt('e', 'b', days(1))], deals: [dl('d', 'b')] }, NOW)
    expect(cards).toEqual([])
  })
})

describe('picture, Watch and fee', () => {
  it('uses the video thumbnail and a Watch link when a spotlight with a video is linked', () => {
    const cards = buildPartnerCards(
      { ...none, partners: [partner('a')], events: [evt('e', 'a', days(2))], spotlights: [sp('s', { businessId: 'a', youtubeVideoId: 'dQw4w9WgXcQ' })] },
      NOW,
    )
    expect(cards[0].imageUrl).toBe('https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg')
    expect(cards[0].hasVideo).toBe(true)
    expect(cards[0].watchHref).toBe('/spotlights/sp-s')
  })

  it('prefers the spotlight made for the event over the business one', () => {
    const cards = buildPartnerCards(
      {
        ...none,
        partners: [partner('a')],
        events: [evt('e', 'a', days(2))],
        spotlights: [
          sp('biz', { businessId: 'a', youtubeVideoId: 'AAAAAAAAAAA', publishedAt: days(-1) }),
          sp('evt', { eventId: 'e', youtubeVideoId: 'BBBBBBBBBBB', publishedAt: days(-20) }),
        ],
      },
      NOW,
    )
    expect(cards[0].imageUrl).toContain('BBBBBBBBBBB')
    expect(cards[0].watchHref).toBe('/spotlights/sp-evt')
  })

  it('shows no Watch link without a video, and falls back to the event picture, then the cover', () => {
    let cards = buildPartnerCards({ ...none, partners: [partner('a')], events: [evt('e', 'a', days(2), { heroImageUrl: 'https://img/hero.jpg' })], spotlights: [sp('s', { businessId: 'a' })] }, NOW)
    expect(cards[0].watchHref).toBeNull()
    expect(cards[0].hasVideo).toBe(false)
    expect(cards[0].imageUrl).toBe('https://img/hero.jpg')

    cards = buildPartnerCards({ ...none, partners: [partner('a')], events: [evt('e', 'a', days(2))] }, NOW)
    expect(cards[0].imageUrl).toBe('https://img/cover-a.jpg')
  })

  it('ignores a malformed video id instead of building a URL from it', () => {
    const cards = buildPartnerCards(
      { ...none, partners: [partner('a')], events: [evt('e', 'a', days(2))], spotlights: [sp('s', { businessId: 'a', youtubeVideoId: '"><script>' })] },
      NOW,
    )
    expect(cards[0].hasVideo).toBe(false)
    expect(cards[0].watchHref).toBeNull()
    expect(cards[0].imageUrl).toBe('https://img/cover-a.jpg')
  })

  it('shows the fee text, "Free", or nothing for an event; the code or description for a deal', () => {
    const fee = (e: Partial<ShowcaseEvent>) =>
      buildPartnerCards({ ...none, partners: [partner('a')], events: [evt('e', 'a', days(1), e)] }, NOW)[0].feeOrOffer
    expect(fee({ priceText: '$15 at the door', isFree: true })).toBe('$15 at the door')
    expect(fee({ isFree: true })).toBe('Free')
    expect(fee({})).toBeNull()

    const offer = (d: Partial<ShowcaseDeal>) =>
      buildPartnerCards({ ...none, partners: [partner('a')], deals: [dl('d', 'a', d)] }, NOW)[0].feeOrOffer
    expect(offer({ code: 'TACO2', description: 'Buy one get one' })).toBe('Use code TACO2')
    expect(offer({ description: 'Buy one get one' })).toBe('Buy one get one')
    expect(offer({})).toBeNull()
  })
})

describe('order and limit', () => {
  it('sorts soonest first: events by start, deals by when they end, articles last', () => {
    const cards = buildPartnerCards(
      {
        partners: [partner('art'), partner('deal'), partner('ev5'), partner('ev2'), partner('open')],
        events: [evt('e5', 'ev5', days(5)), evt('e2', 'ev2', days(2))],
        deals: [dl('d1', 'deal', { expiresAt: days(3) }), dl('d2', 'open')],
        spotlights: [sp('s', { businessId: 'art' })],
      },
      NOW,
    )
    expect(cards.map((c) => c.businessSlug)).toEqual(['slug-ev2', 'slug-deal', 'slug-ev5', 'slug-open', 'slug-art'])
  })

  it('breaks ties by business name', () => {
    const cards = buildPartnerCards(
      { ...none, partners: [partner('b', { name: 'Zeta' }), partner('a', { name: 'Alpha' })], events: [evt('x', 'b', days(2)), evt('y', 'a', days(2))] },
      NOW,
    )
    expect(cards.map((c) => c.businessName)).toEqual(['Alpha', 'Zeta'])
  })

  it('shows at most 8 cards, keeping the soonest', () => {
    const partners = Array.from({ length: 12 }, (_, i) => partner(`p${i}`))
    const events = partners.map((p, i) => evt(`e${i}`, p.id, days(12 - i)))
    const cards = buildPartnerCards({ ...none, partners, events }, NOW)
    expect(cards).toHaveLength(8)
    expect(cards[0].title).toBe('Event e11')
    expect(cards[7].title).toBe('Event e4')
  })

  it('gives a business one card even with several events', () => {
    const cards = buildPartnerCards(
      { ...none, partners: [partner('a')], events: [evt('1', 'a', days(1)), evt('2', 'a', days(2)), evt('3', 'a', days(3))] },
      NOW,
    )
    expect(cards).toHaveLength(1)
  })
})
