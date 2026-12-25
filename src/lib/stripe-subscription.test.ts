import { describe, expect, it } from 'vitest'
import { subscriptionPeriodEnd } from './stripe-subscription'

describe('subscriptionPeriodEnd', () => {
  it('reads current_period_end from the subscription items (Stripe API 2025-03-31 and later)', () => {
    const sub = { items: { data: [{ current_period_end: 1_800_000_000 }] } }
    expect(subscriptionPeriodEnd(sub)?.toISOString()).toBe(new Date(1_800_000_000 * 1000).toISOString())
  })

  it('uses the latest end when a subscription has several items', () => {
    const sub = { items: { data: [{ current_period_end: 1_800_000_000 }, { current_period_end: 1_800_100_000 }] } }
    expect(subscriptionPeriodEnd(sub)?.getTime()).toBe(1_800_100_000 * 1000)
  })

  it('falls back to the top-level field used by older API versions', () => {
    expect(subscriptionPeriodEnd({ current_period_end: 1_700_000_000 })?.getTime()).toBe(1_700_000_000 * 1000)
  })

  it('prefers the items over the top-level field', () => {
    const sub = { current_period_end: 1_700_000_000, items: { data: [{ current_period_end: 1_800_000_000 }] } }
    expect(subscriptionPeriodEnd(sub)?.getTime()).toBe(1_800_000_000 * 1000)
  })

  it('returns null, never an Invalid Date, when there is no usable period (the old billing_period_end bug)', () => {
    // The webhook used to do new Date(undefined * 1000) here, which is an Invalid Date and made the write throw.
    expect(subscriptionPeriodEnd({ billing_period_end: 1_800_000_000 } as never)).toBeNull()
    expect(subscriptionPeriodEnd({})).toBeNull()
    expect(subscriptionPeriodEnd({ items: { data: [] } })).toBeNull()
    expect(subscriptionPeriodEnd({ items: { data: [{ current_period_end: null }] } })).toBeNull()
    expect(subscriptionPeriodEnd({ current_period_end: 0 })).toBeNull()
    expect(subscriptionPeriodEnd(null)).toBeNull()
    expect(subscriptionPeriodEnd(undefined)).toBeNull()
  })
})
