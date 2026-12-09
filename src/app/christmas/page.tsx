import Link from 'next/link'
import { Camera, Vote, Sparkles, CalendarDays, Store, Star, Tag, Gift } from 'lucide-react'
import { CHRISTMAS_CONFIG, getContestState } from '@/lib/christmas'
import { getPublicEntries } from '@/lib/christmas-queries'
import { ChristmasExplorer } from '@/components/christmas/ChristmasExplorer'
import { Countdown } from '@/components/christmas/Countdown'

export const dynamic = 'force-dynamic'

const fmt = (iso: string) =>
  new Date(iso).toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'America/Los_Angeles' })

export default async function ChristmasPage() {
  const state = getContestState()
  let entries: Awaited<ReturnType<typeof getPublicEntries>> = []
  try {
    entries = await getPublicEntries()
  } catch (err) {
    // Tables not migrated yet (or DB hiccup) - render an empty contest rather than a 500.
    console.error('[christmas] could not load entries', err)
  }
  const c = CHRISTMAS_CONFIG

  const countdown =
    state.phase === 'upcoming'
      ? { target: c.submissionsOpen, label: 'Entries open in' }
      : state.phase === 'open'
        ? { target: c.votingOpen, label: 'Voting opens in' }
        : state.phase === 'voting'
          ? { target: c.votingClose, label: 'Entries & voting close in' }
          : null

  return (
    <main>
      {/* Hero */}
      <section className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 pt-12 pb-8 text-center md:text-left">
        <div className="mt-4 grid gap-8 md:grid-cols-[1.5fr_1fr] md:items-end">
          <div>
            <p className="text-xs uppercase tracking-[0.25em] text-[#f5c451]/80">Moreno Valley holiday lights</p>
            <h1 className="font-christmas text-5xl sm:text-6xl md:text-7xl leading-[0.95] text-[#f5c451] drop-shadow-[0_0_26px_rgba(245,196,81,0.35)]">
              {c.title}
            </h1>
            <p className="mt-4 max-w-xl text-lg text-emerald-50/90">
              Moreno Valley&apos;s Christmas home decorating contest. Add your house to the map in under a minute,
              then tour the best displays in town and vote for your favorite.
            </p>
            <div className="mt-6 flex flex-wrap justify-center md:justify-start gap-3">
              {state.submissionsOpen ? (
                <Link href="/christmas/enter" className="rounded-xl bg-[#c62828] hover:bg-[#d93b3b] text-white font-bold px-6 py-3 transition">
                  🎄 Add your home
                </Link>
              ) : (
                <span className="rounded-xl border border-[#1d5c3f] px-6 py-3 font-semibold text-emerald-100/80">
                  Entries close{state.phase === 'closed' ? 'd' : ''} {fmt(c.submissionsClose)}
                </span>
              )}
              <a href="#map" className="rounded-xl border border-[#1d5c3f] hover:bg-[#123c2a] px-6 py-3 font-semibold transition">
                Explore the map
              </a>
            </div>
            <p className="mt-4 text-sm text-emerald-100/70">
              No account, no approval queue - one entry per address, live instantly.
            </p>
          </div>
          <div className="flex flex-col items-center md:items-end gap-5">
            <div className="rounded-2xl border border-[#1d5c3f] bg-[#0a2418] p-5 text-center shadow-[0_0_36px_rgba(245,196,81,0.14)]">
              <Gift className="w-10 h-10 text-[#f5c451] mx-auto" />
              <p className="mt-2 font-christmas text-2xl text-[#f5c451] leading-none">1st · 2nd · 3rd</p>
              <p className="mt-1 text-xs uppercase tracking-[0.18em] text-emerald-100/70">Yard sign prizes</p>
            </div>
            {countdown && <Countdown {...countdown} />}
          </div>
        </div>
      </section>

      {/* Map + voting */}
      <section id="map" className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-6 scroll-mt-24">
        <ChristmasExplorer
          initialEntries={entries}
          initialState={state}
          categories={c.categories}
          votingOpensLabel={fmt(c.votingOpen)}
          submissionsOpen={state.submissionsOpen}
        />
      </section>

      {/* How it works */}
      <section className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-12">
        <h2 className="font-christmas text-4xl text-[#f5c451] mb-6">How it works</h2>
        <div className="grid gap-4 md:grid-cols-3">
          {[
            { icon: Camera, t: '1. Add your house', d: 'Street address and you are done - name, photos and details are all optional.' },
            { icon: Sparkles, t: '2. It goes live instantly', d: 'No approval queue. Your pin shows up on the map the moment you submit.' },
            { icon: Vote, t: '3. Vote & tour', d: `One vote per house, per person, through ${fmt(c.votingClose)}. Then plan a drive.` },
          ].map(({ icon: Icon, t, d }) => (
            <div key={t} className="rounded-2xl border border-[#1d5c3f] bg-[#0a2418] p-5">
              <Icon className="w-6 h-6 text-[#f5c451] mb-3" />
              <h3 className="font-semibold text-white">{t}</h3>
              <p className="mt-1 text-sm text-emerald-100/80">{d}</p>
            </div>
          ))}
        </div>
        <p className="mt-4 text-xs text-emerald-100/60">
          Winners announced {fmt(c.winnersAnnounced)}. Entries are anonymous by default. The only restriction is one entry per
          address - everything else (contact info, exact address) stays private unless you opt in.
        </p>
      </section>

      {/* Prizes */}
      {(c.prizes.length > 0 || c.sponsors.length > 0) && (
        <section className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 pb-12">
          <div className="grid gap-4 md:grid-cols-2">
            {c.prizes.length > 0 && (
              <div className="rounded-2xl border border-[#1d5c3f] bg-[#0a2418] p-6">
                <h2 className="font-christmas text-3xl text-[#f5c451] mb-3">Prizes</h2>
                <ul className="space-y-2 text-sm">
                  {c.prizes.map((p) => (
                    <li key={p.place} className="flex gap-2"><span className="font-semibold text-white">{p.place}:</span><span className="text-emerald-100/80">{p.prize}</span></li>
                  ))}
                </ul>
              </div>
            )}
            <div className="rounded-2xl border border-[#1d5c3f] bg-[#0a2418] p-6">
              <h2 className="font-christmas text-3xl text-[#f5c451] mb-3">Just for entering</h2>
              <p className="text-sm text-emerald-100/80">
                The first {c.participationSignLimit} homes to register receive a free competition
                participation sign for their yard. Add your house early to claim yours.
              </p>
            </div>
          </div>
          {c.sponsors.length > 0 && (
            <div className="mt-4 rounded-2xl border border-[#1d5c3f] bg-[#0a2418] p-6">
              <h2 className="font-christmas text-3xl text-[#f5c451] mb-3">Sponsors</h2>
              <ul className="flex flex-wrap gap-2">
                {c.sponsors.map((s) => (
                  <li key={s.name}>
                    {s.url ? <a href={s.url} target="_blank" rel="noopener noreferrer sponsored" className="rounded-full bg-[#123c2a] px-3 py-1 text-sm hover:bg-[#195039]">{s.name}</a>
                      : <span className="rounded-full bg-[#123c2a] px-3 py-1 text-sm">{s.name}</span>}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      {/* Cross-promo */}
      <section className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 pb-16">
        <div className="rounded-3xl border border-[#1d5c3f] bg-gradient-to-br from-[#0e2f20] to-[#06140d] p-8">
          <h2 className="font-christmas text-3xl text-[#f5c451]">More to do in Moreno Valley</h2>
          <p className="mt-1 text-emerald-100/80 text-sm max-w-2xl">
            MoVal Living is the local guide to Moreno Valley businesses, events and community. While you&apos;re out on the lights tour:
          </p>
          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { href: '/events', icon: CalendarDays, t: 'Holiday events', d: 'Tree lightings, markets and family fun' },
              { href: '/search', icon: Store, t: 'Local businesses', d: 'Restaurants, shops and services' },
              { href: '/best-of', icon: Star, t: 'Best of Moreno Valley', d: 'Vote for your local favorites' },
              { href: '/deals', icon: Tag, t: 'Local deals', d: 'Save at neighborhood businesses' },
            ].map(({ href, icon: Icon, t, d }) => (
              <Link key={href} href={href} className="rounded-2xl border border-[#1d5c3f] bg-[#0a2418] p-4 hover:border-[#f5c451] transition">
                <Icon className="w-5 h-5 text-[#f5c451] mb-2" />
                <div className="font-semibold text-white text-sm">{t}</div>
                <div className="text-xs text-emerald-100/70">{d}</div>
              </Link>
            ))}
          </div>
          <p className="mt-6 text-xs text-emerald-100/60">
            Local business? <Link className="underline" href="/submit">Get listed on MoVal Living</Link>. Looking for the
            spooky stuff? <Link className="underline" href="/halloween">The 2026 Haunted Homes contest is archived here</Link>.
          </p>
        </div>
      </section>
    </main>
  )
}
