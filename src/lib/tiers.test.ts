import { describe, expect, it } from 'vitest'
import {
  BUSINESS_TIERS,
  CHECKOUT_TIER_TO_BUSINESS_TIER,
  PARTNER_TIERS,
  isPaidTier,
  isPartnerBusiness,
  isPartnerTier,
  parseCheckoutTier,
  tierAtLeast,
  tierLabel,
  tierRank,
} from './tiers'
import { EXPECTED_AMOUNT_CENTS, STRIPE_PRICE_ENV, priceEnvName, resolvePriceId } from './stripe-prices'

describe('tier order', () => {
  it('runs Free < Featured < Showcase Partner < Expert Partner', () => {
    expect(BUSINESS_TIERS).toEqual(['FREE', 'FEATURED', 'SHOWCASE_PARTNER', 'EXPERT_PARTNER'])
    expect(BUSINESS_TIERS.map(tierRank)).toEqual([0, 1, 2, 3])
  })

  it('each tier includes everything below it', () => {
    expect(isPaidTier('FREE')).toBe(false)
    for (const t of ['FEATURED', 'SHOWCASE_PARTNER', 'EXPERT_PARTNER']) expect(isPaidTier(t)).toBe(true)
    expect(isPartnerTier('FEATURED')).toBe(false)
    expect(isPartnerTier('SHOWCASE_PARTNER')).toBe(true)
    expect(isPartnerTier('EXPERT_PARTNER')).toBe(true)
    expect(tierAtLeast('EXPERT_PARTNER', 'SHOWCASE_PARTNER')).toBe(true)
    expect(tierAtLeast('SHOWCASE_PARTNER', 'EXPERT_PARTNER')).toBe(false)
    expect([...PARTNER_TIERS]).toEqual(['SHOWCASE_PARTNER', 'EXPERT_PARTNER'])
  })

  it('treats unknown or missing tiers as Free', () => {
    expect(tierRank(undefined)).toBe(0)
    expect(tierRank(null)).toBe(0)
    expect(tierRank('NOPE')).toBe(0)
    expect(tierLabel('NOPE')).toBe('Free')
  })

  it('counts a manually flagged Expert Partner as a partner even on the Free tier', () => {
    expect(isPartnerBusiness({ tier: 'FREE', isExpertPartner: true })).toBe(true)
    expect(isPartnerBusiness({ tier: 'FEATURED', isExpertPartner: false })).toBe(false)
    expect(isPartnerBusiness({ tier: 'SHOWCASE_PARTNER' })).toBe(true)
  })

  it('has the labels used on the dashboard', () => {
    expect(tierLabel('FEATURED')).toBe('Featured')
    expect(tierLabel('SHOWCASE_PARTNER')).toBe('Showcase Partner')
    expect(tierLabel('EXPERT_PARTNER')).toBe('Expert Partner')
  })
})

describe('checkout tiers and prices', () => {
  it('maps ?tier= to a business tier, defaulting to featured', () => {
    expect(parseCheckoutTier('showcase')).toBe('showcase')
    expect(parseCheckoutTier('expert')).toBe('expert')
    expect(parseCheckoutTier('featured')).toBe('featured')
    expect(parseCheckoutTier('bogus')).toBe('featured')
    expect(parseCheckoutTier(null)).toBe('featured')
    expect(CHECKOUT_TIER_TO_BUSINESS_TIER.showcase).toBe('SHOWCASE_PARTNER')
  })

  it('reads each price ID from its own env var', () => {
    expect(priceEnvName('showcase', 'monthly')).toBe('STRIPE_PRICE_SHOWCASE_MONTHLY')
    expect(priceEnvName('showcase', 'yearly')).toBe('STRIPE_PRICE_SHOWCASE_YEARLY')
    expect(STRIPE_PRICE_ENV.featured.monthly).toBe('STRIPE_PRICE_MONTHLY')
    const env = { STRIPE_PRICE_SHOWCASE_MONTHLY: 'price_sm', STRIPE_PRICE_SHOWCASE_YEARLY: 'price_sy', STRIPE_PRICE_EXPERT_MONTHLY: 'price_em' }
    expect(resolvePriceId('showcase', 'monthly', env)).toBe('price_sm')
    expect(resolvePriceId('showcase', 'yearly', env)).toBe('price_sy')
    expect(resolvePriceId('expert', 'yearly', env)).toBeUndefined()
    expect(resolvePriceId('featured', 'monthly', {})).toBeUndefined()
  })

  it('charges $29/$199, $99/$799 and $197/$997', () => {
    expect(EXPECTED_AMOUNT_CENTS).toEqual({
      featured: { monthly: 2900, yearly: 19900 },
      showcase: { monthly: 9900, yearly: 79900 },
      expert: { monthly: 19700, yearly: 99700 },
    })
  })
})
