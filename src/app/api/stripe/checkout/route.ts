import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import { getStripe } from '@/lib/stripe'
import { eq } from 'drizzle-orm'
import { db, owner as ownerTable, business as businessTable } from '@/db'
import { CHECKOUT_TIER_TO_BUSINESS_TIER, parseCheckoutTier, type CheckoutTier } from '@/lib/tiers'
import { TIER_DISPLAY_NAME, priceEnvName, resolvePriceId } from '@/lib/stripe-prices'

export type { CheckoutTier }

// GET handler — diagnostic only. Returns which Stripe env vars are set
// so admins can verify the checkout button will work.
export async function GET(req: NextRequest) {
  const session = await auth()
  if (!session?.user?.id || session.user.role !== 'ADMIN') {
    return NextResponse.json(
      { error: 'Use POST to start checkout; admin-only diagnostic on GET' },
      { status: 401 }
    )
  }
  return NextResponse.json({
    envConfigured: {
      stripeMonthly: !!process.env.STRIPE_PRICE_MONTHLY,
      stripeYearly: !!process.env.STRIPE_PRICE_YEARLY,
      showcaseMonthly: !!process.env.STRIPE_PRICE_SHOWCASE_MONTHLY,
      showcaseYearly: !!process.env.STRIPE_PRICE_SHOWCASE_YEARLY,
      expertMonthly: !!process.env.STRIPE_PRICE_EXPERT_MONTHLY,
      expertYearly: !!process.env.STRIPE_PRICE_EXPERT_YEARLY,
    },
    message: 'Use POST to actually start a checkout',
  })
}

export async function POST(req: NextRequest) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { searchParams } = new URL(req.url)
  const interval = searchParams.get('interval') === 'yearly' ? 'yearly' : 'monthly'
  const tier: CheckoutTier = parseCheckoutTier(searchParams.get('tier'))
  const tierName = TIER_DISPLAY_NAME[tier]

  const owner = await db.query.owner.findFirst({
    where: eq(ownerTable.id, session.user.id),
    with: { business: true },
  })

  if (!owner?.business) {
    return NextResponse.json({ error: 'No business found for this account' }, { status: 404 })
  }

  // Already on an active subscription? A second checkout would start a SECOND
  // subscription and bill the business twice (the webhook keeps whichever event
  // arrives last). Same tier: say so. Different tier: send them to the billing
  // portal to change plan instead of stacking subscriptions.
  if (
    owner.business.stripeSubscriptionId &&
    ['active', 'trialing'].includes(owner.business.subscriptionStatus ?? '')
  ) {
    if (owner.business.tier === CHECKOUT_TIER_TO_BUSINESS_TIER[tier]) {
      return NextResponse.json({ error: `Already subscribed to ${tierName}` }, { status: 400 })
    }
    return NextResponse.json(
      {
        error: `You already have an active subscription. To switch to ${tierName}, use "Manage billing" on your dashboard to change plan, so you are not charged twice.`,
      },
      { status: 409 }
    )
  }

  const priceId = resolvePriceId(tier, interval)

  if (!priceId) {
    return NextResponse.json(
      {
        error: `${tierName} price not configured. Set ${priceEnvName(tier, 'monthly')} / ${priceEnvName(tier, 'yearly')} env vars.`,
      },
      { status: 500 }
    )
  }

  // Validate the price ID against Stripe BEFORE creating the session.
  // Catches stale/rotated/deleted price IDs early with a clear, actionable
  // error message — instead of a generic Stripe 400 the user can't fix.
  try {
    await getStripe().prices.retrieve(priceId)
  } catch (priceErr) {
    const msg = priceErr instanceof Error ? priceErr.message : String(priceErr)
    console.error(`[Stripe Checkout] Price ID ${priceId} invalid: ${msg}`)
    return NextResponse.json(
      {
        error: `${tierName} price (${priceId}) not found in Stripe. The env var ${priceEnvName(tier, interval)} is stale or wrong. Re-create the product in your Stripe Dashboard and paste the new price ID into the deploy environment.`,
        badPriceId: priceId,
        hint:
          'If you recently switched Stripe accounts, recreated products, or are migrating from test→live mode, the old price IDs no longer exist. Get the fresh price IDs from Stripe Dashboard → Products → click the price → copy the `price_...` ID.',
      },
      { status: 500 }
    )
  }

  const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://www.moval.living'

  // Upsert Stripe customer
  let customerId = owner.business.stripeCustomerId
  if (!customerId) {
    const customer = await getStripe().customers.create({
      email: owner.email,
      name: owner.business.name,
      metadata: { businessId: owner.business.id },
    })
    customerId = customer.id
    await db
      .update(businessTable)
      .set({ stripeCustomerId: customerId })
      .where(eq(businessTable.id, owner.business.id))
  }

  const checkoutSession = await getStripe().checkout.sessions.create({
    customer: customerId,
    mode: 'subscription',
    payment_method_types: ['card'],
    line_items: [{ price: priceId, quantity: 1 }],
    success_url: `${appUrl}/dashboard?upgrade=success&tier=${tier}`,
    cancel_url: `${appUrl}/dashboard?upgrade=canceled&tier=${tier}`,
    metadata: {
      businessId: owner.business.id,
      tier, // 'featured' | 'showcase' | 'expert' — used by webhook to pick the right tier
    },
    subscription_data: {
      metadata: {
        businessId: owner.business.id,
        tier,
      },
    },
  })

  if (!checkoutSession.url) {
    return NextResponse.json({ error: 'Failed to create checkout session' }, { status: 500 })
  }

  return NextResponse.json({ url: checkoutSession.url })
}