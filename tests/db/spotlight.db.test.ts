/**
 * Business Spotlight links (GuestPost.businessId / eventId) against the throwaway database:
 * saving them through the admin API, the checks on bad ids, what the public queries return,
 * and what happens to a spotlight when its event is deleted.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { eq } from 'drizzle-orm'

vi.mock('@/auth', () => ({ auth: vi.fn() }))
vi.mock('@/lib/revalidate', () => ({
  revalidateBusinessData: vi.fn(),
  revalidateEventData: vi.fn(),
  revalidateParkData: vi.fn(),
  revalidatePostData: vi.fn(),
  revalidateAuthorData: vi.fn(),
  revalidateBestOfData: vi.fn(),
  revalidateBestOfVoteData: vi.fn(),
  revalidateCategoryData: vi.fn(),
}))

import { auth } from '@/auth'
import { db, business, category, event, guestPost } from '@/db'
import { PATCH as patchPost } from '@/app/api/admin/posts/[id]/route'
import { getBusinessSpotlights, getEventSpotlight, safeYoutubeId, youtubeThumbnailUrl, youtubeWatchUrl } from '@/lib/spotlights'
import { resetDb } from './helpers'

const asAdmin = () => vi.mocked(auth).mockResolvedValue({ user: { id: 'admin-1', role: 'ADMIN' } } as never)
const json = (body: unknown) =>
  new Request('http://test.local/x', { method: 'PATCH', body: JSON.stringify(body), headers: { 'content-type': 'application/json' } })
const ctx = (id: string) => ({ params: Promise.resolve({ id }) })

async function seed() {
  const [cat] = await db.insert(category).values({ name: 'Food', slug: 'food', icon: 'x' }).returning()
  const [biz] = await db
    .insert(business)
    .values({
      slug: 'acme', name: 'Acme', description: 'd', categoryId: cat.id, address: '1 Main', zip: '92553',
      status: 'APPROVED', tier: 'SHOWCASE_PARTNER',
    })
    .returning()
  const [ev] = await db
    .insert(event)
    .values({ slug: 'taco-tuesday', title: 'Taco Tuesday', startsAt: new Date(Date.now() + 3 * 86400000), source: 'ADMIN', businessId: biz.id })
    .returning()
  return { biz, ev }
}

const spotlight = (over: Partial<typeof guestPost.$inferInsert> = {}) => ({
  slug: `sp-${Math.random().toString(36).slice(2, 8)}`,
  postType: 'SPOTLIGHT',
  title: 'Acme spotlight',
  excerpt: 'A short story',
  body: 'Body',
  status: 'published',
  publishedAt: new Date(),
  youtubeVideoId: 'dQw4w9WgXcQ',
  ...over,
})

beforeEach(async () => {
  await resetDb()
  vi.mocked(auth).mockReset()
})

describe('admin saving the links', () => {
  it('saves a business and an event on a spotlight, and clears them with an empty value', async () => {
    asAdmin()
    const { biz, ev } = await seed()
    const [post] = await db.insert(guestPost).values(spotlight({ status: 'draft', publishedAt: null })).returning()

    let res = await patchPost(json({ businessId: biz.id, eventId: ev.id }) as never, ctx(post.id))
    expect(res.status).toBe(200)
    let row = await db.query.guestPost.findFirst({ where: eq(guestPost.id, post.id) })
    expect(row?.businessId).toBe(biz.id)
    expect(row?.eventId).toBe(ev.id)

    res = await patchPost(json({ businessId: '', eventId: null }) as never, ctx(post.id))
    expect(res.status).toBe(200)
    row = await db.query.guestPost.findFirst({ where: eq(guestPost.id, post.id) })
    expect(row?.businessId).toBeNull()
    expect(row?.eventId).toBeNull()
  })

  it('leaves the links alone when the request does not mention them', async () => {
    asAdmin()
    const { biz } = await seed()
    const [post] = await db.insert(guestPost).values(spotlight({ businessId: biz.id })).returning()
    await patchPost(json({ title: 'New title' }) as never, ctx(post.id))
    const row = await db.query.guestPost.findFirst({ where: eq(guestPost.id, post.id) })
    expect(row?.title).toBe('New title')
    expect(row?.businessId).toBe(biz.id)
  })

  it('answers 400 with a clear message for a business or event that does not exist', async () => {
    asAdmin()
    const [post] = await db.insert(guestPost).values(spotlight()).returning()

    let res = await patchPost(json({ businessId: 'nope' }) as never, ctx(post.id))
    expect(res.status).toBe(400)
    expect((await res.json()).error).toBe('Linked business not found')

    res = await patchPost(json({ eventId: 'nope' }) as never, ctx(post.id))
    expect(res.status).toBe(400)
    expect((await res.json()).error).toBe('Linked event not found')
  })

  it('refuses non-admins', async () => {
    vi.mocked(auth).mockResolvedValue({ user: { id: 'u1', role: 'USER' } } as never)
    const [post] = await db.insert(guestPost).values(spotlight()).returning()
    expect((await patchPost(json({ businessId: 'x' }) as never, ctx(post.id))).status).toBe(401)
  })
})

describe('what the public pages read', () => {
  it('returns only published spotlights linked to the business, newest first', async () => {
    const { biz } = await seed()
    await db.insert(guestPost).values([
      spotlight({ title: 'Older', businessId: biz.id, publishedAt: new Date('2026-01-01') }),
      spotlight({ title: 'Newer', businessId: biz.id, publishedAt: new Date('2026-06-01') }),
      spotlight({ title: 'Draft', businessId: biz.id, status: 'draft', publishedAt: null }),
      spotlight({ title: 'Guest post', businessId: biz.id, postType: 'GUEST' }),
      spotlight({ title: 'Unlinked' }),
    ])
    const rows = await getBusinessSpotlights(biz.id)
    expect(rows.map((r) => r.title)).toEqual(['Newer', 'Older'])
  })

  it('returns the published spotlight linked to an event, and null when there is none', async () => {
    const { ev } = await seed()
    expect(await getEventSpotlight(ev.id)).toBeNull()
    await db.insert(guestPost).values(spotlight({ title: 'Draft one', eventId: ev.id, status: 'draft', publishedAt: null }))
    expect(await getEventSpotlight(ev.id)).toBeNull()
    await db.insert(guestPost).values(spotlight({ title: 'Live one', eventId: ev.id }))
    expect((await getEventSpotlight(ev.id))?.title).toBe('Live one')
  })

  it('goes to NULL, and keeps the post, when the linked event or business is deleted', async () => {
    const { biz, ev } = await seed()
    const [post] = await db.insert(guestPost).values(spotlight({ businessId: biz.id, eventId: ev.id })).returning()
    await db.delete(event).where(eq(event.id, ev.id))
    let row = await db.query.guestPost.findFirst({ where: eq(guestPost.id, post.id) })
    expect(row?.eventId).toBeNull()
    expect(row?.businessId).toBe(biz.id)
    await db.delete(business).where(eq(business.id, biz.id))
    row = await db.query.guestPost.findFirst({ where: eq(guestPost.id, post.id) })
    expect(row).toBeTruthy()
    expect(row?.businessId).toBeNull()
  })
})

describe('YouTube helpers', () => {
  it('builds thumbnail and watch URLs only from a plausible video id', () => {
    expect(safeYoutubeId('dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ')
    expect(youtubeThumbnailUrl('dQw4w9WgXcQ')).toBe('https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg')
    expect(youtubeWatchUrl('dQw4w9WgXcQ')).toBe('https://www.youtube.com/watch?v=dQw4w9WgXcQ')
    for (const bad of ['', '  ', null, undefined, 'x', 'has space in it', '"><script>', 'a'.repeat(40)]) {
      expect(safeYoutubeId(bad)).toBeNull()
      expect(youtubeThumbnailUrl(bad)).toBeNull()
      expect(youtubeWatchUrl(bad)).toBeNull()
    }
  })
})
