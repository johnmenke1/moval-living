import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import { getStripe } from '@/lib/stripe'
import { EXPECTED_AMOUNT_CENTS, STRIPE_PRICE_ENV, type BillingInterval } from '@/lib/stripe-prices'
import type { CheckoutTier } from '@/lib/tiers'

/**
 * POST /api/admin/diagnostics/stripe-prices
 *
 * Admin-only. Verifies each STRIPE_PRICE_* env var by calling Stripe's
 * prices.retrieve() for each. Returns a per-tier diagnostic so you can
 * quickly see which price IDs are valid in the current Stripe account
 * and which need to be recreated.
 *
 * Use this after switching Stripe accounts, recreating products, or
 * migrating test→live.
 */
export async function POST(_req: NextRequest) {
  const session = await auth()
  if (!session?.user?.id || session.user.role !== 'ADMIN') {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  // One entry per tier and interval (featured, showcase, expert x monthly, yearly): the price ID from
  // its env var, plus the amount and interval it must have.
  const tiers = Object.keys(STRIPE_PRICE_ENV) as CheckoutTier[]
  const intervals: BillingInterval[] = ['monthly', 'yearly']
  const prices: Record<string, string | undefined> = {}
  const expected: Record<string, { cents: number; interval: 'month' | 'year'; envVar: string }> = {}
  for (const tier of tiers) {
    for (const interval of intervals) {
      const key = `${tier}_${interval}`
      const envVar = STRIPE_PRICE_ENV[tier][interval]
      prices[key] = process.env[envVar]
      expected[key] = { cents: EXPECTED_AMOUNT_CENTS[tier][interval], interval: interval === 'monthly' ? 'month' : 'year', envVar }
    }
  }

  const results: Record<string, {
    envValue: string | undefined
    valid: boolean
    detail?: string
    amount?: string
    interval?: string
    active?: boolean
    errorCode?: string
    envVar?: string
    /** True when Stripe's amount and billing interval are what this tier should charge. */
    matchesExpected?: boolean
    expected?: string
  }> = {}

  const stripe = getStripe()
  for (const [key, id] of Object.entries(prices)) {
    if (!id) {
      results[key] = {
        envValue: undefined,
        valid: false,
        envVar: expected[key].envVar,
        detail: `env var ${expected[key].envVar} not set`,
      }
      continue
    }
    try {
      const price = await stripe.prices.retrieve(id)
      const want = expected[key]
      const matches = price.unit_amount === want.cents && price.recurring?.interval === want.interval && price.currency === 'usd'
      results[key] = {
        envValue: id,
        valid: true,
        envVar: want.envVar,
        amount: `${(price.unit_amount ?? 0) / 100} ${price.currency?.toUpperCase()}`,
        interval: price.recurring?.interval ?? 'one-time',
        active: price.active,
        matchesExpected: matches,
        expected: `${want.cents / 100} USD per ${want.interval}`,
        detail: !price.active
          ? 'valid but inactive — reactivate in Stripe Dashboard'
          : matches
            ? 'valid'
            : `valid, but it does not charge ${want.cents / 100} USD per ${want.interval}. Wrong price copied into ${want.envVar}?`,
      }
    } catch (err) {
      const e = err as Error & { raw?: { code?: string; message?: string } }
      results[key] = {
        envValue: id,
        valid: false,
        envVar: expected[key].envVar,
        errorCode: e.raw?.code,
        detail: e.raw?.message ?? e.message,
      }
    }
  }

  const allValid = Object.values(results).every((r) => r.valid && r.active !== false && r.matchesExpected !== false)
  const allSet = Object.values(results).every((r) => r.envValue)

  return NextResponse.json({
    allValid,
    allSet,
    results,
    hint: allValid
      ? 'All price IDs are valid in the current Stripe account.'
      : 'Some price IDs are invalid. They may be from a different Stripe account, or the products may have been deleted. Re-create the missing products in Stripe Dashboard and paste the new price IDs into Vercel.',
  })
}