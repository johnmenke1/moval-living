/**
 * The end of a subscription's current billing period, as a Date (or null).
 *
 * Bug this replaces: the webhook read `subscription.billing_period_end`, a field that does
 * not exist on Stripe subscriptions. It came back undefined, `new Date(NaN)` is an Invalid
 * Date, the database write threw, and `checkout.session.completed` answered 500, so a
 * customer who had paid never got their tier.
 *
 * Where the date really is: from Stripe API 2025-03-31 ("basil") on, the period lives on each
 * subscription ITEM (`items.data[].current_period_end`, Unix seconds). Older API versions put
 * `current_period_end` on the subscription itself. This reads the items first (the latest
 * end among them), falls back to the top-level field, and returns null when neither is a
 * usable number, so a missing date never fails a payment webhook.
 */
type PeriodLike = {
  current_period_end?: number | null
  items?: { data?: Array<{ current_period_end?: number | null }> | null } | null
}

export function subscriptionPeriodEnd(sub: PeriodLike | null | undefined): Date | null {
  if (!sub) return null
  const candidates: number[] = []
  for (const item of sub.items?.data ?? []) {
    if (typeof item?.current_period_end === 'number') candidates.push(item.current_period_end)
  }
  if (candidates.length === 0 && typeof sub.current_period_end === 'number') {
    candidates.push(sub.current_period_end)
  }
  const seconds = candidates.length ? Math.max(...candidates) : NaN
  if (!Number.isFinite(seconds) || seconds <= 0) return null
  return new Date(seconds * 1000)
}
