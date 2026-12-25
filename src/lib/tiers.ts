/**
 * Business tiers in one place, lowest to highest:
 *
 *   FREE < FEATURED ($29) < SHOWCASE_PARTNER ($99) < EXPERT_PARTNER ($197)
 *
 * Each tier includes everything in the tier below it, so every perk check is
 * "is the business at least tier X", never "is it exactly tier X". Use
 * `tierAtLeast` instead of comparing `business.tier` to a literal.
 */
export const BUSINESS_TIERS = ['FREE', 'FEATURED', 'SHOWCASE_PARTNER', 'EXPERT_PARTNER'] as const
export type BusinessTier = (typeof BUSINESS_TIERS)[number]

/** The two tiers that count as a "Partner" (events and specials on the home page, partner badge). */
export const PARTNER_TIERS = ['SHOWCASE_PARTNER', 'EXPERT_PARTNER'] as const

/** Every tier above FREE. */
export const PAID_TIERS = ['FEATURED', 'SHOWCASE_PARTNER', 'EXPERT_PARTNER'] as const

const RANK: Record<BusinessTier, number> = {
  FREE: 0,
  FEATURED: 1,
  SHOWCASE_PARTNER: 2,
  EXPERT_PARTNER: 3,
}

export function tierRank(tier: string | null | undefined): number {
  return tier && tier in RANK ? RANK[tier as BusinessTier] : 0
}

/** True when `tier` is `min` or any tier above it. */
export function tierAtLeast(tier: string | null | undefined, min: BusinessTier): boolean {
  return tierRank(tier) >= RANK[min]
}

/** Featured or above: badge, homepage section, priority search, gallery, deals. */
export const isPaidTier = (tier: string | null | undefined) => tierAtLeast(tier, 'FEATURED')

/** Showcase Partner or Expert Partner. */
export const isPartnerTier = (tier: string | null | undefined) => tierAtLeast(tier, 'SHOWCASE_PARTNER')

/**
 * A "partner" business: on a partner tier, or manually flagged as an Expert
 * Partner (the flag can be set by an admin without a subscription).
 */
export function isPartnerBusiness(b: { tier?: string | null; isExpertPartner?: boolean | null }): boolean {
  return Boolean(b.isExpertPartner) || isPartnerTier(b.tier)
}

export const TIER_LABELS: Record<BusinessTier, string> = {
  FREE: 'Free',
  FEATURED: 'Featured',
  SHOWCASE_PARTNER: 'Showcase Partner',
  EXPERT_PARTNER: 'Expert Partner',
}

export function tierLabel(tier: string | null | undefined): string {
  return tier && tier in TIER_LABELS ? TIER_LABELS[tier as BusinessTier] : TIER_LABELS.FREE
}

/** Marketing prices, shown on /pricing. The real prices live in Stripe (STRIPE_PRICE_* env vars). */
export const TIER_PRICING = {
  FEATURED: { monthly: 29, yearly: 199 },
  SHOWCASE_PARTNER: { monthly: 99, yearly: 799 },
  EXPERT_PARTNER: { monthly: 197, yearly: 997 },
} as const

/** Stripe checkout `?tier=` values. */
export type CheckoutTier = 'featured' | 'showcase' | 'expert'

export const CHECKOUT_TIER_TO_BUSINESS_TIER: Record<CheckoutTier, BusinessTier> = {
  featured: 'FEATURED',
  showcase: 'SHOWCASE_PARTNER',
  expert: 'EXPERT_PARTNER',
}

export function parseCheckoutTier(value: string | null | undefined): CheckoutTier {
  return value === 'expert' ? 'expert' : value === 'showcase' ? 'showcase' : 'featured'
}
