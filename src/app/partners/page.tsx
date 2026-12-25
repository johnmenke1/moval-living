import type { Metadata } from 'next'
import Link from 'next/link'
import { and, asc, eq } from 'drizzle-orm'
import { db, business as businessTable, category as categoryTable } from '@/db'
import { Sparkles, Check, Clock, Megaphone } from 'lucide-react'
import { ExpertPartnerBadge } from '@/components/business/ExpertPartnerBadge'

export const metadata: Metadata = {
  title: 'Moreno Valley Expert Partners — moval.living',
  description:
    'One business per category gets featured, interviewed, and promoted across moval.living and our social channels every month. Showcase Partners put their events and specials on the home page.',
  alternates: { canonical: 'https://www.moval.living/partners' },
}

export const dynamic = 'force-dynamic'

async function getPartnersData() {
  const [partners, categories, allCategories] = await Promise.all([
    db.query.business.findMany({
      where: and(eq(businessTable.isExpertPartner, true), eq(businessTable.status, 'APPROVED')),
      columns: {
        id: true,
        slug: true,
        expertPartnerSlug: true,
        name: true,
        tagline: true,
        logo: true,
        coverImage: true,
        isExpertPartner: true,
        foundingPartnerSince: true,
      },
      with: { category: { columns: { id: true, name: true, slug: true } } },
      orderBy: [asc(businessTable.foundingPartnerSince), asc(businessTable.name)],
    }),
    db.query.business.findMany({
      where: and(eq(businessTable.isExpertPartner, true), eq(businessTable.status, 'APPROVED')),
      columns: { categoryId: true },
    }),
    db.query.category.findMany({
      columns: { id: true, name: true, slug: true, icon: true },
      orderBy: asc(categoryTable.name),
    }),
  ])

  const claimedCategoryIds = new Set(partners.map((p) => p.category.id))
  return { partners, allCategories, claimedCategoryIds }
}

export default async function PartnersPage() {
  const { partners, allCategories, claimedCategoryIds } = await getPartnersData()

  return (
    <div className="bg-[#f0efeb] min-h-screen">
      {/* Hero */}
      <section className="bg-gradient-to-br from-[#007a7f] to-[#00405c] text-white py-20">
        <div className="container-max text-center max-w-3xl mx-auto">
          <div className="inline-flex items-center gap-2 bg-white/10 backdrop-blur-sm border border-white/20 text-white text-sm font-semibold px-4 py-1.5 rounded-full mb-6">
            <Sparkles className="w-4 h-4" />
            Limited partnerships — one business per category
          </div>
          <h1 className="text-4xl md:text-5xl font-bold mb-4">
            Moreno Valley Expert Partners
          </h1>
          <p className="text-white/85 text-lg max-w-2xl mx-auto">
            Real local exposure, every month. One business per category gets featured,
            interviewed, and promoted across moval.living and our social channels — a
            true ongoing local PR engine, not a directory ad.
          </p>
        </div>
      </section>

      {/* Open Categories + Active Partners */}
      <section className="container-max py-16">
        <div className="grid lg:grid-cols-2 gap-10 max-w-6xl mx-auto">
          {/* Available Categories */}
          <div>
            <h2 className="text-2xl font-bold text-[#1a2e35] mb-4 flex items-center gap-2">
              <Clock className="w-6 h-6 text-[#007a7f]" />
              See Open Categories
            </h2>
            <p className="text-[#5a6c72] mb-6 text-sm">
              These categories are still available. Claim yours before a competitor does.
            </p>
            <div className="space-y-2">
              {allCategories.length === 0 && (
                <p className="text-sm text-[#5a6c72]">No categories yet.</p>
              )}
              {allCategories.map((cat) => {
                const claimed = claimedCategoryIds.has(cat.id)
                return (
                  <div
                    key={cat.id}
                    className={`flex items-center justify-between p-3 rounded-lg border ${
                      claimed
                        ? 'bg-slate-50 border-slate-200'
                        : 'bg-white border-[#007a7f]/30 hover:border-[#007a7f]'
                    }`}
                  >
                    <span
                      className={`font-medium ${
                        claimed ? 'text-slate-400 line-through' : 'text-[#1a2e35]'
                      }`}
                    >
                      {cat.name}
                    </span>
                    {claimed ? (
                      <span className="text-xs font-bold text-slate-500 uppercase tracking-wide">
                        Claimed
                      </span>
                    ) : (
                      <Link
                        href={`/pricing?category=${cat.slug}`}
                        className="text-xs font-bold text-[#007a7f] hover:underline uppercase tracking-wide"
                      >
                        Available →
                      </Link>
                    )}
                  </div>
                )
              })}
            </div>
          </div>

          {/* Active Partners */}
          <div>
            <h2 className="text-2xl font-bold text-[#1a2e35] mb-4 flex items-center gap-2">
              <Sparkles className="w-6 h-6 text-amber-500" />
              Our Expert Partners
            </h2>
            <p className="text-[#5a6c72] mb-6 text-sm">
              Businesses who&apos;ve claimed their category slot and are getting featured monthly.
            </p>
            {partners.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-xl p-8 text-center">
                <p className="text-[#5a6c72]">
                  No Expert Partners yet. Be the first — your category could be the first claimed.
                </p>
                <Link
                  href="/pricing"
                  className="inline-block mt-4 px-6 py-2 bg-[#007a7f] text-white font-semibold rounded-lg hover:bg-[#006a70]"
                >
                  Become a Partner
                </Link>
              </div>
            ) : (
              <div className="space-y-4">
                {partners.map((p) => (
                  <Link
                    key={p.id}
                    href={`/partners/${p.expertPartnerSlug || p.slug}`}
                    className="block bg-white border border-slate-200 rounded-xl p-5 hover:border-[#007a7f] hover:shadow-md transition-all"
                  >
                    <div className="flex items-start gap-4">
                      {p.logo ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={p.logo}
                          alt={`${p.name} logo`}
                          className="w-14 h-14 rounded-lg object-contain border border-slate-100 bg-white"
                        />
                      ) : (
                        <div className="w-14 h-14 rounded-lg bg-gradient-to-br from-[#007a7f]/10 to-[#00405c]/10 flex items-center justify-center">
                          <span className="text-xl font-bold text-[#007a7f]/40">
                            {p.name[0]}
                          </span>
                        </div>
                      )}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h3 className="font-bold text-[#1a2e35] truncate">{p.name}</h3>
                            <p className="text-xs text-[#5a6c72] mt-0.5">
                              {p.category.name}
                            </p>
                          </div>
                          <ExpertPartnerBadge
                            business={{
                              isExpertPartner: p.isExpertPartner,
                              foundingPartnerSince: p.foundingPartnerSince,
                            }}
                            variant="inline"
                          />
                        </div>
                        {p.tagline && (
                          <p className="text-sm text-[#5a6c72] mt-2 line-clamp-2">
                            {p.tagline}
                          </p>
                        )}
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* What You Get — condensed from main pitch */}
      <section className="bg-white border-y border-slate-200 py-16">
        <div className="container-max max-w-5xl mx-auto">
          <h2 className="text-3xl font-bold text-[#1a2e35] text-center mb-10">
            What Expert Partners Get
          </h2>
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[
              {
                title: 'Category Exclusivity',
                body: 'You\'re the only business in your category with this placement. Once claimed, off the market.',
              },
              {
                title: 'Monthly Featured Story',
                body: 'A real interview-based feature story published on moval.living, optimized for local + AI-search.',
              },
              {
                title: 'Featured Listing Included',
                body: 'Premium placement across category and search pages — a $29/mo value, bundled in.',
              },
              {
                title: 'Social Promotion',
                body: 'Every feature story shared across moval.living social accounts — likes, shares, dedicated intro post.',
              },
              {
                title: 'Showcase Partner Included',
                body: 'Your events and specials on the home page, a Partner badge and calendar ranking — a $99/mo value, bundled in.',
              },
              {
                title: 'Monthly Performance Recap',
                body: 'A one-page summary of story views and listing clicks — see exactly what your placement is doing.',
              },
            ].map((feat) => (
              <div
                key={feat.title}
                className="bg-[#f0efeb] border border-slate-200 rounded-xl p-6"
              >
                <div className="flex items-start gap-2 mb-2">
                  <Check className="w-5 h-5 text-[#007a7f] flex-shrink-0 mt-0.5" />
                  <h3 className="font-bold text-[#1a2e35]">{feat.title}</h3>
                </div>
                <p className="text-sm text-[#5a6c72] pl-7">{feat.body}</p>
              </div>
            ))}
          </div>

          <div className="text-center mt-12">
            <Link
              href="/pricing"
              className="inline-block px-8 py-3 bg-[#007a7f] text-white font-semibold rounded-lg hover:bg-[#006a70] text-lg"
            >
              See Pricing &amp; Claim Your Category →
            </Link>
          </div>
        </div>
      </section>

      {/* Showcase Partner explainer */}
      <section id="showcase" className="py-16" data-testid="showcase-explainer">
        <div className="container-max max-w-5xl mx-auto">
          <div className="mx-auto max-w-3xl text-center">
            <div className="inline-flex items-center gap-2 rounded-full border border-sky-200 bg-sky-50 px-4 py-1.5 text-sm font-semibold text-sky-800">
              <Megaphone className="h-4 w-4" aria-hidden />
              Showcase Partner — $99/mo or $799/yr
            </div>
            <h2 className="mt-4 text-3xl font-bold text-[#1a2e35]">Have an event or a special? Showcase it.</h2>
            <p className="mt-3 text-[#5a6c72]">
              Showcase Partner is for businesses with something coming up: a weekly night, a tasting, a
              class, a sale. It sits between Featured and Expert Partner, includes everything in Featured,
              and has no category limit, so it is open to every business, not one per category.
            </p>
          </div>

          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {[
              {
                title: 'On the home page',
                body: 'Your next event in the coming two weeks, or a current deal, or your latest spotlight story, in the Partner Events & Specials section right under the search, with a Watch button when there is a video.',
              },
              {
                title: 'On the calendar',
                body: 'A Partner badge, and your events rank ahead of regular listings on the events calendar. Partners also get their own filter: /events?partner=1.',
              },
              {
                title: 'On your listing',
                body: 'Your upcoming events and spotlight story show on your business page, with the fee or price you want people to see.',
              },
            ].map((item) => (
              <div key={item.title} className="rounded-xl border border-slate-200 bg-white p-6">
                <div className="mb-2 flex items-start gap-2">
                  <Check className="mt-0.5 h-5 w-5 flex-shrink-0 text-sky-700" />
                  <h3 className="font-bold text-[#1a2e35]">{item.title}</h3>
                </div>
                <p className="pl-7 text-sm text-[#5a6c72]">{item.body}</p>
              </div>
            ))}
          </div>

          <p className="mx-auto mt-8 max-w-2xl text-center text-sm text-[#5a6c72]">
            Events are added by our team: submit yours at{' '}
            <Link href="/submit/event" className="text-[#007a7f] hover:underline">/submit/event</Link>{' '}
            and we link it to your business. Expert Partner includes all of this, plus the monthly feature story.
          </p>

          <div className="mt-8 text-center">
            <Link
              href="/pricing"
              className="inline-block rounded-lg bg-sky-700 px-8 py-3 text-lg font-semibold text-white hover:bg-sky-800"
            >
              Become a Showcase Partner →
            </Link>
          </div>
        </div>
      </section>
    </div>
  )
}