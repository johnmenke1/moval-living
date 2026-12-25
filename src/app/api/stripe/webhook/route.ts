import { NextRequest, NextResponse } from 'next/server'
import { getStripe } from '@/lib/stripe'
import { eq } from 'drizzle-orm'
import { db, business, requireRow } from '@/db'
import Stripe from 'stripe'
import { CHECKOUT_TIER_TO_BUSINESS_TIER, isPaidTier, type CheckoutTier } from '@/lib/tiers'
import { subscriptionPeriodEnd } from '@/lib/stripe-subscription'
type Tier = typeof business.$inferSelect['tier']

/**
 * Stripe webhook handler — Featured, Showcase Partner and Expert Partner tiers.
 *
 * The checkout route embeds `tier` ('featured' | 'showcase' | 'expert') in both the
 * session metadata AND the subscription metadata. We use that to decide
 * which tier to set on the Business row. This means we DON'T need a
 * per-tier product/price lookup table.
 *
 * On cancel/revoke, the tier reverts to FREE — Expert Partner is special:
 * we also flip `isExpertPartner = false` so the badge disappears from the
 * listing until Johnny manually re-enrolls the business.
 *
 * On the FIRST transition to a paid tier (FEATURED, SHOWCASE_PARTNER or EXPERT_PARTNER),
 * we stamp `featuredAt` so the homepage "X just upgraded" ticker has data
 * to surface. Idempotent: only set when featuredAt is currently null, so
 * renewals and re-subscriptions don't bump the timestamp.
 */

function resolveTierFromMetadata(tier: string | undefined): Tier {
  return tier && tier in CHECKOUT_TIER_TO_BUSINESS_TIER
    ? CHECKOUT_TIER_TO_BUSINESS_TIER[tier as CheckoutTier]
    : 'FEATURED'
}

export async function POST(req: NextRequest) {
  const body = await req.text()
  const sig = req.headers.get('stripe-signature')
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET

  if (!sig || !webhookSecret) {
    return NextResponse.json({ error: 'Missing signature or webhook secret' }, { status: 400 })
  }

  let event: Stripe.Event
  try {
    event = getStripe().webhooks.constructEvent(body, sig, webhookSecret)
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    console.error('[Stripe Webhook] Signature verification failed:', message)
    return NextResponse.json({ error: 'Invalid signature' }, { status: 400 })
  }

  try {
    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object as Stripe.Checkout.Session
        const businessId = session.metadata?.businessId
        const tierMeta = session.metadata?.tier
        if (!businessId) break

        const subscription = await getStripe().subscriptions.retrieve(
          session.subscription as string,
          { expand: ['items.data.price'] }
        )
        const sub = subscription as unknown as Record<string, unknown>

        const newTier = resolveTierFromMetadata(tierMeta)
        const isExpert = newTier === 'EXPERT_PARTNER'

        // Only stamp featuredAt on the FIRST upgrade to a premium tier.
        // Idempotent: re-subscribing after a cancel won't bump the date.
        const existing = await db.query.business.findFirst({
          where: eq(business.id, businessId),
          columns: { featuredAt: true },
        })
        const shouldStampFeaturedAt =
          !!existing &&
          !existing.featuredAt &&
          isPaidTier(newTier)

        requireRow(
          await db
            .update(business)
            .set({
              tier: newTier,
              stripeCustomerId: session.customer as string,
              stripeSubscriptionId: sub.id as string,
              subscriptionStatus: sub.status as string,
              // Read from the subscription items; see src/lib/stripe-subscription.ts.
              subscriptionCurrentPeriodEnd: subscriptionPeriodEnd(subscription),
              ...(isExpert ? { isExpertPartner: true } : {}),
              ...(shouldStampFeaturedAt ? { featuredAt: new Date() } : {}),
            })
            .where(eq(business.id, businessId))
            .returning({ id: business.id }),
          'Business not found'
        )
        console.log(
          `[Stripe] Business ${businessId} upgraded to ${newTier} via checkout.session.completed`
        )
        break
      }

      case 'customer.subscription.updated': {
        const subRaw = event.data.object as Stripe.Subscription
        const businessId = subRaw.metadata?.businessId
        const tierMeta = subRaw.metadata?.tier
        if (!businessId) break

        const isActive = ['active', 'trialing'].includes(subRaw.status)
        const tier = isActive ? resolveTierFromMetadata(tierMeta) : ('FREE' as Tier)
        const isExpert = tier === 'EXPERT_PARTNER'
        const periodEnd = subscriptionPeriodEnd(subRaw)

        requireRow(
          await db
            .update(business)
            .set({
              tier,
              subscriptionStatus: subRaw.status,
              subscriptionCurrentPeriodEnd: periodEnd,
              ...(isExpert ? { isExpertPartner: true } : { isExpertPartner: false }),
            })
            .where(eq(business.id, businessId))
            .returning({ id: business.id }),
          'Business not found'
        )
        console.log(
          `[Stripe] Business ${businessId} subscription updated to ${subRaw.status} → tier=${tier}`
        )
        break
      }

      case 'customer.subscription.deleted': {
        const sub = event.data.object as Stripe.Subscription
        const businessId = sub.metadata?.businessId
        const tierMeta = sub.metadata?.tier
        if (!businessId) break

        const wasExpert = tierMeta === 'expert'

        requireRow(
          await db
            .update(business)
            .set({
              tier: 'FREE',
              subscriptionStatus: 'canceled',
              stripeSubscriptionId: null,
              ...(wasExpert ? { isExpertPartner: false } : {}),
            })
            .where(eq(business.id, businessId))
            .returning({ id: business.id }),
          'Business not found'
        )
        console.log(
          `[Stripe] Business ${businessId} subscription canceled — reverted to FREE` +
            (wasExpert ? ' (Expert Partner flag cleared)' : '')
        )
        break
      }
    }
  } catch (err) {
    console.error('[Stripe Webhook] DB update failed:', err)
    return NextResponse.json({ error: 'DB update failed' }, { status: 500 })
  }

  return NextResponse.json({ received: true })
}