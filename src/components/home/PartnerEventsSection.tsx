import Link from 'next/link'
import { ArrowRight, Calendar, Play, Tag } from 'lucide-react'
import PartnerBadge from '@/components/events/PartnerBadge'
import type { PartnerCard } from '@/lib/partner-showcase-cards'

/**
 * Home page "Partner Events & Specials": up to 8 cards from Showcase and Expert Partners, soonest
 * first. On a phone the cards scroll sideways and snap (CSS only, nothing auto-advances); from a
 * tablet up they sit in a grid, 4 across on desktop so 8 cards make 2 rows of 4.
 * Renders nothing when there are no cards.
 */
const TZ = 'America/Los_Angeles'

const fmtEventWhen = (iso: string) => {
  const d = new Date(iso)
  const day = d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: TZ })
  const time = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: TZ })
  return `${day} · ${time}`
}

const fmtDealEnds = (iso: string) =>
  `Ends ${new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: TZ })}`

const KIND_LABEL: Record<PartnerCard['kind'], string> = { event: 'Event', deal: 'Special', article: 'Story' }

export function PartnerEventsSection({ cards }: { cards: PartnerCard[] }) {
  if (cards.length === 0) return null

  return (
    <section className="border-b border-slate-200 bg-slate-50" aria-labelledby="partner-events-heading" data-testid="partner-events">
      <div className="container-max py-10 md:py-14">
        <div className="mb-6 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <h2 id="partner-events-heading" className="text-3xl font-bold leading-tight text-text md:text-4xl">
              Partner Events &amp; Specials
            </h2>
            <p className="mt-2 max-w-xl text-text-secondary">
              What our Partner businesses have coming up, and the deals running right now.
            </p>
          </div>
          <Link
            href="/events?partner=1"
            className="inline-flex items-center gap-1 whitespace-nowrap font-semibold text-primary transition-all hover:gap-2"
          >
            See all <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </div>

        {/* Phone: one row that swipes sideways, snapping card by card. Tablet and up: a grid. */}
        <ul
          className="-mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-3 md:mx-0 md:grid md:snap-none md:grid-cols-2 md:overflow-visible md:px-0 md:pb-0 lg:grid-cols-4"
          aria-label="Partner events and specials, swipe for more"
          tabIndex={0}
        >
          {cards.map((c) => (
            <li key={c.key} className="w-[80%] shrink-0 snap-start sm:w-[46%] md:w-auto md:shrink">
              <article className="flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white">
                <Link href={c.detailsHref} className="relative block aspect-[16/9] overflow-hidden bg-slate-100">
                  {c.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={c.imageUrl} alt="" className="h-full w-full object-cover" loading="lazy" />
                  ) : (
                    <span className="flex h-full w-full items-center justify-center bg-gradient-to-br from-primary/10 to-secondary/10 text-4xl font-bold text-primary/30">
                      {c.businessName[0]}
                    </span>
                  )}
                  <PartnerBadge className="absolute left-3 top-3 shadow" />
                  {c.hasVideo && (
                    <span className="absolute inset-0 flex items-center justify-center bg-black/15" aria-hidden>
                      <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white/90 text-primary shadow">
                        <Play className="h-5 w-5 fill-current" />
                      </span>
                    </span>
                  )}
                </Link>

                <div className="flex flex-1 flex-col p-4">
                  <p className="text-xs font-bold uppercase tracking-wide text-text-secondary">
                    <Link href={`/business/${c.businessSlug}`} className="hover:text-primary">{c.businessName}</Link>
                  </p>
                  <h3 className="mt-1 line-clamp-2 text-base font-bold leading-snug text-text">{c.title}</h3>

                  <div className="mt-2 space-y-1 text-sm text-text-secondary">
                    <p className="flex items-center gap-1.5">
                      {c.kind === 'deal' ? <Tag className="h-4 w-4 shrink-0" aria-hidden /> : <Calendar className="h-4 w-4 shrink-0" aria-hidden />}
                      <span>
                        {c.startsAt
                          ? fmtEventWhen(c.startsAt)
                          : c.endsAt
                            ? fmtDealEnds(c.endsAt)
                            : KIND_LABEL[c.kind]}
                      </span>
                    </p>
                    {c.feeOrOffer && <p className="line-clamp-2 font-semibold text-text">{c.feeOrOffer}</p>}
                  </div>

                  <div className="mt-auto flex gap-2 pt-4">
                    {c.watchHref && (
                      <Link
                        href={c.watchHref}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-white transition-colors hover:bg-primary/90"
                      >
                        <Play className="h-3.5 w-3.5 fill-current" aria-hidden /> Watch
                      </Link>
                    )}
                    <Link
                      href={c.detailsHref}
                      className="inline-flex flex-1 items-center justify-center rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-text transition-colors hover:border-primary/40 hover:text-primary"
                    >
                      Details
                    </Link>
                  </div>
                </div>
              </article>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
