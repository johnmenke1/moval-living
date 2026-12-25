/**
 * Stripe webhook and checkout against the throwaway database. Only Stripe itself
 * (`@/lib/stripe`) and the session (`@/auth`) are stubbed; the route handlers and the
 * database are real.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { eq } from 'drizzle-orm'

vi.mock('@/auth', () => ({ auth: vi.fn() }))

const stripeMock = {
  webhooks: { constructEvent: vi.fn() },
  subscriptions: { retrieve: vi.fn() },
  prices: { retrieve: vi.fn() },
  customers: { create: vi.fn() },
  checkout: { sessions: { create: vi.fn() } },
}
vi.mock('@/lib/stripe', () => ({ getStripe: () => stripeMock }))

import { auth } from '@/auth'
import { db, business, category, owner } from '@/db'
import { POST as webhook } from '@/app/api/stripe/webhook/route'
import { POST as checkout } from '@/app/api/stripe/checkout/route'
import { resetDb } from './helpers'

async function makeBusiness(over: Partial<typeof business.$inferInsert> = {}) {
  const [cat] = await db.insert(category).values({ name: 'Food', slug: 'food', icon: 'x' }).returning()
  const [own] = await db.insert(owner).values({ email: 'owner@example.com', name: 'Owner' }).returning()
  const [biz] = await db
    .insert(business)
    .values({
      slug: 'acme', name: 'Acme', description: 'd', categoryId: cat.id, address: '1 Main', zip: '92553',
      ownerId: own.id, claimedAt: new Date(), status: 'APPROVED', ...over,
    })
    .returning()
  return { cat, own, biz }
}

const webhookRequest = () =>
  new Request('http://test.local/api/stripe/webhook', {
    method: 'POST',
    body: '{}',
    headers: { 'stripe-signature': 'sig' },
  })

const completed = (businessId: string, tier: string) => ({
  type: 'checkout.session.completed',
  data: { object: { metadata: { businessId, tier }, subscription: 'sub_1', customer: 'cus_1' } },
})

const SECONDS = 1_900_000_000

beforeEach(async () => {
  await resetDb()
  vi.resetAllMocks()
  process.env.STRIPE_WEBHOOK_SECRET = 'whsec_test'
})

describe('stripe webhook', () => {
  it('upgrades to Showcase Partner when the period end is on the subscription items', async () => {
    const { biz } = await makeBusiness()
    stripeMock.webhooks.constructEvent.mockReturnValue(completed(biz.id, 'showcase'))
    stripeMock.subscriptions.retrieve.mockResolvedValue({
      id: 'sub_1', status: 'active', items: { data: [{ current_period_end: SECONDS }] },
    })

    const res = await webhook(webhookRequest() as never)
    expect(res.status).toBe(200)

    const row = await db.query.business.findFirst({ where: eq(business.id, biz.id) })
    expect(row?.tier).toBe('SHOWCASE_PARTNER')
    expect(row?.isExpertPartner).toBe(false)
    expect(row?.stripeSubscriptionId).toBe('sub_1')
    expect(row?.subscriptionStatus).toBe('active')
    expect(row?.subscriptionCurrentPeriodEnd?.getTime()).toBe(SECONDS * 1000)
    expect(row?.featuredAt).not.toBeNull()
  })

  it('still upgrades the tier when the subscription has no period field at all (the billing_period_end bug)', async () => {
    const { biz } = await makeBusiness()
    stripeMock.webhooks.constructEvent.mockReturnValue(completed(biz.id, 'showcase'))
    // Before the fix the webhook read subscription.billing_period_end, got undefined, built an
    // Invalid Date, the write threw and the route answered 500, so the customer never got the tier.
    stripeMock.subscriptions.retrieve.mockResolvedValue({ id: 'sub_1', status: 'active', items: { data: [] } })

    const res = await webhook(webhookRequest() as never)
    expect(res.status).toBe(200)

    const row = await db.query.business.findFirst({ where: eq(business.id, biz.id) })
    expect(row?.tier).toBe('SHOWCASE_PARTNER')
    expect(row?.subscriptionCurrentPeriodEnd).toBeNull()
  })

  it('Expert Partner checkout sets the expert flag; Featured does not', async () => {
    const { biz } = await makeBusiness()
    stripeMock.subscriptions.retrieve.mockResolvedValue({
      id: 'sub_1', status: 'active', items: { data: [{ current_period_end: SECONDS }] },
    })

    stripeMock.webhooks.constructEvent.mockReturnValue(completed(biz.id, 'expert'))
    await webhook(webhookRequest() as never)
    let row = await db.query.business.findFirst({ where: eq(business.id, biz.id) })
    expect(row?.tier).toBe('EXPERT_PARTNER')
    expect(row?.isExpertPartner).toBe(true)

    stripeMock.webhooks.constructEvent.mockReturnValue(completed(biz.id, 'featured'))
    await webhook(webhookRequest() as never)
    row = await db.query.business.findFirst({ where: eq(business.id, biz.id) })
    expect(row?.tier).toBe('FEATURED')
  })

  it('subscription.updated keeps Showcase while active and drops to Free when it lapses', async () => {
    const { biz } = await makeBusiness({ tier: 'SHOWCASE_PARTNER', stripeSubscriptionId: 'sub_1', subscriptionStatus: 'active' })
    const updated = (status: string) => ({
      type: 'customer.subscription.updated',
      data: { object: { id: 'sub_1', status, metadata: { businessId: biz.id, tier: 'showcase' }, items: { data: [{ current_period_end: SECONDS }] } } },
    })

    stripeMock.webhooks.constructEvent.mockReturnValue(updated('active'))
    await webhook(webhookRequest() as never)
    let row = await db.query.business.findFirst({ where: eq(business.id, biz.id) })
    expect(row?.tier).toBe('SHOWCASE_PARTNER')
    expect(row?.subscriptionCurrentPeriodEnd?.getTime()).toBe(SECONDS * 1000)

    stripeMock.webhooks.constructEvent.mockReturnValue(updated('canceled'))
    await webhook(webhookRequest() as never)
    row = await db.query.business.findFirst({ where: eq(business.id, biz.id) })
    expect(row?.tier).toBe('FREE')
  })

  it('subscription.deleted reverts a Showcase business to Free', async () => {
    const { biz } = await makeBusiness({ tier: 'SHOWCASE_PARTNER', stripeSubscriptionId: 'sub_1', subscriptionStatus: 'active' })
    stripeMock.webhooks.constructEvent.mockReturnValue({
      type: 'customer.subscription.deleted',
      data: { object: { id: 'sub_1', metadata: { businessId: biz.id, tier: 'showcase' } } },
    })
    await webhook(webhookRequest() as never)
    const row = await db.query.business.findFirst({ where: eq(business.id, biz.id) })
    expect(row?.tier).toBe('FREE')
    expect(row?.stripeSubscriptionId).toBeNull()
  })

  it('rejects a bad signature', async () => {
    stripeMock.webhooks.constructEvent.mockImplementation(() => {
      throw new Error('bad signature')
    })
    const res = await webhook(webhookRequest() as never)
    expect(res.status).toBe(400)
  })
})

describe('stripe checkout', () => {
  const asOwner = (id: string) => vi.mocked(auth).mockResolvedValue({ user: { id, role: 'USER' } } as never)
  const post = (qs: string) => new Request(`http://test.local/api/stripe/checkout?${qs}`, { method: 'POST' })

  beforeEach(() => {
    process.env.STRIPE_PRICE_SHOWCASE_MONTHLY = 'price_showcase_m'
    process.env.STRIPE_PRICE_SHOWCASE_YEARLY = 'price_showcase_y'
    process.env.STRIPE_PRICE_MONTHLY = 'price_featured_m'
    stripeMock.prices.retrieve.mockResolvedValue({ id: 'ok' })
    stripeMock.customers.create.mockResolvedValue({ id: 'cus_new' })
    stripeMock.checkout.sessions.create.mockResolvedValue({ url: 'https://checkout.test/session' })
  })

  it('?tier=showcase starts a subscription checkout with the Showcase price and metadata', async () => {
    const { own, biz } = await makeBusiness()
    asOwner(own.id)

    const res = await checkout(post('tier=showcase&interval=yearly') as never)
    expect(res.status).toBe(200)
    expect((await res.json()).url).toBe('https://checkout.test/session')

    const args = stripeMock.checkout.sessions.create.mock.calls[0][0]
    expect(args.mode).toBe('subscription')
    expect(args.line_items).toEqual([{ price: 'price_showcase_y', quantity: 1 }])
    expect(args.metadata).toEqual({ businessId: biz.id, tier: 'showcase' })
    expect(args.subscription_data.metadata).toEqual({ businessId: biz.id, tier: 'showcase' })
    expect(args.success_url).toContain('tier=showcase')
  })

  it('reports a clear error when the Showcase price is not configured', async () => {
    const { own } = await makeBusiness()
    asOwner(own.id)
    delete process.env.STRIPE_PRICE_SHOWCASE_MONTHLY

    const res = await checkout(post('tier=showcase&interval=monthly') as never)
    expect(res.status).toBe(500)
    expect((await res.json()).error).toContain('STRIPE_PRICE_SHOWCASE_MONTHLY')
    expect(stripeMock.checkout.sessions.create).not.toHaveBeenCalled()
  })

  it('refuses a second checkout at the same tier', async () => {
    const { own } = await makeBusiness({ tier: 'SHOWCASE_PARTNER', stripeSubscriptionId: 'sub_1', subscriptionStatus: 'active' })
    asOwner(own.id)
    const res = await checkout(post('tier=showcase&interval=monthly') as never)
    expect(res.status).toBe(400)
    expect(stripeMock.checkout.sessions.create).not.toHaveBeenCalled()
  })

  it('refuses a checkout at a different tier while a subscription is active (no double billing)', async () => {
    const { own } = await makeBusiness({ tier: 'FEATURED', stripeSubscriptionId: 'sub_1', subscriptionStatus: 'active' })
    asOwner(own.id)
    const res = await checkout(post('tier=showcase&interval=monthly') as never)
    expect(res.status).toBe(409)
    expect((await res.json()).error).toContain('Manage billing')
    expect(stripeMock.checkout.sessions.create).not.toHaveBeenCalled()
  })

  it('still lets a lapsed (canceled) subscriber check out again', async () => {
    const { own } = await makeBusiness({ tier: 'FREE', stripeSubscriptionId: null, subscriptionStatus: 'canceled' })
    asOwner(own.id)
    const res = await checkout(post('tier=featured&interval=monthly') as never)
    expect(res.status).toBe(200)
  })

  it('requires a signed-in owner with a business', async () => {
    vi.mocked(auth).mockResolvedValue(null as never)
    expect((await checkout(post('tier=showcase') as never)).status).toBe(401)
  })
})
