import { TIER_PRICING, type CheckoutTier } from './tiers'

export type BillingInterval = 'monthly' | 'yearly'

/** The env var that holds the Stripe price ID for each tier and billing interval. */
export const STRIPE_PRICE_ENV: Record<CheckoutTier, Record<BillingInterval, string>> = {
  featured: { monthly: 'STRIPE_PRICE_MONTHLY', yearly: 'STRIPE_PRICE_YEARLY' },
  showcase: { monthly: 'STRIPE_PRICE_SHOWCASE_MONTHLY', yearly: 'STRIPE_PRICE_SHOWCASE_YEARLY' },
  expert: { monthly: 'STRIPE_PRICE_EXPERT_MONTHLY', yearly: 'STRIPE_PRICE_EXPERT_YEARLY' },
}

/** What each price must charge, in USD cents. The diagnostics route compares Stripe's real amount to this. */
export const EXPECTED_AMOUNT_CENTS: Record<CheckoutTier, Record<BillingInterval, number>> = {
  featured: { monthly: TIER_PRICING.FEATURED.monthly * 100, yearly: TIER_PRICING.FEATURED.yearly * 100 },
  showcase: { monthly: TIER_PRICING.SHOWCASE_PARTNER.monthly * 100, yearly: TIER_PRICING.SHOWCASE_PARTNER.yearly * 100 },
  expert: { monthly: TIER_PRICING.EXPERT_PARTNER.monthly * 100, yearly: TIER_PRICING.EXPERT_PARTNER.yearly * 100 },
}

export function priceEnvName(tier: CheckoutTier, interval: BillingInterval): string {
  return STRIPE_PRICE_ENV[tier][interval]
}

/** The configured Stripe price ID for a tier and interval, or undefined when the env var is not set. */
export function resolvePriceId(
  tier: CheckoutTier,
  interval: BillingInterval,
  env: Record<string, string | undefined> = process.env,
): string | undefined {
  return env[priceEnvName(tier, interval)] || undefined
}

export const TIER_DISPLAY_NAME: Record<CheckoutTier, string> = {
  featured: 'Featured',
  showcase: 'Showcase Partner',
  expert: 'Expert Partner',
}
