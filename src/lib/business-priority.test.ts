import { describe, expect, it } from 'vitest'
import { businessPriority, compareBusinesses, compareBusinessesForSearch } from './business-priority'

const b = (name: string, tier: string, extra: Record<string, unknown> = {}) => ({
  name,
  tier,
  isBestOfWinner: false,
  isExpertPartner: false,
  createdAt: new Date('2026-01-01'),
  ...extra,
})

describe('homepage and category ranking', () => {
  it('puts Showcase Partner between Expert Partner and Featured', () => {
    const list = [
      b('free', 'FREE'),
      b('featured', 'FEATURED'),
      b('showcase', 'SHOWCASE_PARTNER'),
      b('expert', 'EXPERT_PARTNER'),
    ]
    expect([...list].sort(compareBusinesses).map((x) => x.name)).toEqual(['expert', 'showcase', 'featured', 'free'])
  })

  it('ranks a Best Of Featured business below Showcase, above Featured only', () => {
    const list = [
      b('featured', 'FEATURED'),
      b('bestof-featured', 'FEATURED', { isBestOfWinner: true }),
      b('showcase', 'SHOWCASE_PARTNER'),
      b('bestof-only', 'FREE', { isBestOfWinner: true }),
    ]
    expect([...list].sort(compareBusinesses).map((x) => x.name)).toEqual(['showcase', 'bestof-featured', 'featured', 'bestof-only'])
  })

  it('keeps a manually flagged Expert Partner first, even on the Free tier', () => {
    expect(businessPriority(b('x', 'FREE', { isExpertPartner: true }))).toBe(0)
    expect(businessPriority(b('x', 'SHOWCASE_PARTNER'))).toBe(1)
  })

  it('beats Showcase over Featured even when the Featured one is newer or a Best Of winner', () => {
    const showcase = b('showcase', 'SHOWCASE_PARTNER', { createdAt: new Date('2020-01-01') })
    const newerFeatured = b('featured', 'FEATURED', { isBestOfWinner: true, createdAt: new Date('2026-12-01') })
    expect(compareBusinesses(showcase, newerFeatured)).toBeLessThan(0)
  })
})

describe('search ranking', () => {
  it('orders Expert, Showcase, Featured, Best Of, then the rest, A to Z inside a tier', () => {
    const list = [
      b('Zed free', 'FREE'),
      b('Best of', 'FREE', { isBestOfWinner: true }),
      b('Beta featured', 'FEATURED'),
      b('Alpha featured', 'FEATURED'),
      b('Showcase one', 'SHOWCASE_PARTNER'),
      b('Expert one', 'EXPERT_PARTNER'),
    ]
    expect([...list].sort(compareBusinessesForSearch).map((x) => x.name)).toEqual([
      'Expert one', 'Showcase one', 'Alpha featured', 'Beta featured', 'Best of', 'Zed free',
    ])
  })
})
