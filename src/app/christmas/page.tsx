import Link from 'next/link'
import Image from 'next/image'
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
            <p className="text-xs uppercase tracking-[0.25em] text-[#b3202a]/80">Moreno Valley holiday lights</p>
            <h1 className="font-christmas text-5xl sm:text-6xl md:text-7xl leading-[0.95] text-[#b3202a]">
              {c.title}
            </h1>
            <p className="mt-4 max-w-xl text-lg text-[#3a5748]">
              Moreno Valley&apos;s Christmas home decorating contest. Add your house to the map in under a minute,
              then tour the best displays in town and vote for your favorite.
            </p>
            <div className="mt-6 flex flex-wrap justify-center md:justify-start gap-3">
              {state.submissionsOpen ? (
                <Link href="/christmas/enter" className="rounded-xl bg-[#d0342c] hover:bg-[#e04a41] text-white font-bold px-6 py-3 transition">
                  🎄 Add your home
                </Link>
              ) : (
                <span className="rounded-xl border border-[#e6ddc8] px-6 py-3 font-semibold text-[#4a6a5c]">
                  Entries close{state.phase === 'closed' ? 'd' : ''} {fmt(c.submissionsClose)}
                </span>
              )}
              <a href="#map" className="rounded-xl border border-[#e6ddc8] hover:bg-[#f2f8f4] px-6 py-3 font-semibold transition">
                Explore the map
              </a>
            </div>
            <p className="mt-4 text-sm text-[#5d7a6e]">
              No account, no approval queue - one entry per address, live instantly.
            </p>
          </div>
          <div className="flex flex-col items-center md:items-end gap-5">
            <div className="rounded-2xl border border-[#e6ddc8] bg-white p-5 text-center shadow-[0_10px_30px_rgba(20,52,42,0.08)]">
              <Gift className="w-10 h-10 text-[#b3202a] mx-auto" />
              <p className="mt-2 font-christmas text-2xl text-[#b3202a] leading-none">1st · 2nd · 3rd</p>
              <p className="mt-1 text-xs uppercase tracking-[0.18em] text-[#5d7a6e]">Yard sign prizes</p>
            </div>
            {countdown && <Countdown {...countdown} />}
          </div>
        </div>
      </section>

      {/* Presented by the Legion post */}
      <section className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 pb-4">
        <div className="flex flex-col items-center gap-4 rounded-2xl border border-[#e6ddc8] bg-white px-5 py-4 text-center shadow-[0_10px_30px_rgba(20,52,42,0.06)] sm:flex-row sm:text-left">
          <Image
            src={c.hostLogo}
            alt="American Legion Post 574"
            width={500}
            height={500}
            priority
            className="h-16 w-16 shrink-0 object-contain sm:h-20 sm:w-20"
          />
          <div>
            <p className="text-xs uppercase tracking-[0.18em] text-[#b3202a]/80">Presented by</p>
            <p className="font-christmas text-2xl leading-tight text-[#14342a] sm:text-3xl">{c.host}</p>
            <p className="mt-0.5 text-sm text-[#5d7a6e]">
              Moreno Valley&apos;s own American Legion post runs the contest and hands out the yard signs.
            </p>
          </div>
          <a
            href={c.hostUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-xl border border-[#e6ddc8] px-4 py-2 text-sm font-semibold text-[#14342a] transition hover:border-[#d0342c] hover:text-[#b3202a] sm:ml-auto"
          >
            Follow Post 574 on Facebook
          </a>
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
        <h2 className="font-christmas text-4xl text-[#b3202a] mb-6">How it works</h2>
        <div className="grid gap-4 md:grid-cols-3">
          {[
            { icon: Camera, t: '1. Add your house', d: 'Street address and you are done - name, photos and details are all optional.' },
            { icon: Sparkles, t: '2. It goes live instantly', d: 'No approval queue. Your pin shows up on the map the moment you submit.' },
            { icon: Vote, t: '3. Vote & tour', d: `One vote per house, per person, through ${fmt(c.votingClose)}. Then plan a drive.` },
          ].map(({ icon: Icon, t, d }) => (
            <div key={t} className="rounded-2xl border border-[#e6ddc8] bg-white p-5">
              <Icon className="w-6 h-6 text-[#b3202a] mb-3" />
              <h3 className="font-semibold text-[#14342a]">{t}</h3>
              <p className="mt-1 text-sm text-[#4a6a5c]">{d}</p>
            </div>
          ))}
        </div>
        <p className="mt-4 text-xs text-[#6c8779]">
          Winners announced {fmt(c.winnersAnnounced)}. Entries are anonymous by default. The only restriction is one entry per
          address - everything else (contact info, exact address) stays private unless you opt in. The contest is presented by{' '}
          {c.host}.
        </p>
      </section>

      {/* Prizes */}
      {(c.prizes.length > 0 || c.sponsors.length > 0) && (
        <section className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 pb-12">
          <div className="grid gap-4 md:grid-cols-2">
            {c.prizes.length > 0 && (
              <div className="rounded-2xl border border-[#e6ddc8] bg-white p-6">
                <h2 className="font-christmas text-3xl text-[#b3202a] mb-3">Prizes</h2>
                <ul className="space-y-2 text-sm">
                  {c.prizes.map((p) => (
                    <li key={p.place} className="flex gap-2"><span className="font-semibold text-[#14342a]">{p.place}:</span><span className="text-[#4a6a5c]">{p.prize}</span></li>
                  ))}
                </ul>
              </div>
            )}
            <div className="rounded-2xl border border-[#e6ddc8] bg-white p-6">
              <h2 className="font-christmas text-3xl text-[#b3202a] mb-3">Just for entering</h2>
              <p className="text-sm text-[#4a6a5c]">
                The first {c.participationSignLimit} homes to register receive a free competition
                participation sign for their yard. Add your house early to claim yours.
              </p>
            </div>
          </div>
          {c.sponsors.length > 0 && (
            <div className="mt-4 rounded-2xl border border-[#e6ddc8] bg-white p-6">
              <h2 className="font-christmas text-3xl text-[#b3202a] mb-3">Sponsors</h2>
              <ul className="flex flex-wrap gap-2">
                {c.sponsors.map((s) => (
                  <li key={s.name}>
                    {s.url ? <a href={s.url} target="_blank" rel="noopener noreferrer sponsored" className="rounded-full bg-[#f2f8f4] px-3 py-1 text-sm hover:bg-[#e6f1ea]">{s.name}</a>
                      : <span className="rounded-full bg-[#f2f8f4] px-3 py-1 text-sm">{s.name}</span>}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      {/* Cross-promo */}
      <section className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 pb-16">
        <div className="rounded-3xl border border-[#e6ddc8] bg-gradient-to-br from-[#f1fbf4] to-[#fff8e8] p-8">
          <h2 className="font-christmas text-3xl text-[#b3202a]">More to do in Moreno Valley</h2>
          <p className="mt-1 text-[#4a6a5c] text-sm max-w-2xl">
            MoVal Living is the local guide to Moreno Valley businesses, events and community. While you&apos;re out on the lights tour:
          </p>
          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { href: '/events', icon: CalendarDays, t: 'Holiday events', d: 'Tree lightings, markets and family fun' },
              { href: '/search', icon: Store, t: 'Local businesses', d: 'Restaurants, shops and services' },
              { href: '/best-of', icon: Star, t: 'Best of Moreno Valley', d: 'Vote for your local favorites' },
              { href: '/deals', icon: Tag, t: 'Local deals', d: 'Save at neighborhood businesses' },
            ].map(({ href, icon: Icon, t, d }) => (
              <Link key={href} href={href} className="rounded-2xl border border-[#e6ddc8] bg-white p-4 hover:border-[#d0342c] transition">
                <Icon className="w-5 h-5 text-[#b3202a] mb-2" />
                <div className="font-semibold text-[#14342a] text-sm">{t}</div>
                <div className="text-xs text-[#5d7a6e]">{d}</div>
              </Link>
            ))}
          </div>
          <p className="mt-6 text-xs text-[#6c8779]">
            Local business? <Link className="underline" href="/submit">Get listed on MoVal Living</Link>. Looking for the
            spooky stuff? <Link className="underline" href="/halloween">The 2026 Haunted Homes contest is archived here</Link>. The
            Christmas contest is presented by <a className="underline" href={c.hostUrl} target="_blank" rel="noopener noreferrer">{c.host}</a>.
          </p>
        </div>
      </section>
    </main>
  )
}
