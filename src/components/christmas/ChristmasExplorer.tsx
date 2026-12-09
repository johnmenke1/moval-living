'use client'

import dynamic from 'next/dynamic'
import Link from 'next/link'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Search, MapPin, Share2, Navigation, Trophy, Check } from 'lucide-react'
import type { PublicChristmasEntry } from '@/lib/christmas-queries'
import type { ContestState } from '@/lib/christmas'

const ChristmasMap = dynamic(() => import('./ChristmasMap').then((m) => m.ChristmasMap), {
  ssr: false,
  loading: () => <div className="w-full h-full min-h-[320px] rounded-2xl bg-white animate-pulse" />,
})

interface Props {
  initialEntries: PublicChristmasEntry[]
  initialState: ContestState
  categories: string[]
  votingOpensLabel: string
  submissionsOpen: boolean
}

type Sort = 'votes' | 'newest' | 'name'

export function ChristmasExplorer({
  initialEntries,
  initialState,
  categories,
  votingOpensLabel,
  submissionsOpen,
}: Props) {
  const [entries, setEntries] = useState(initialEntries)
  const [state, setState] = useState(initialState)
  const [votedIds, setVotedIds] = useState<Set<string>>(new Set())
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<string>('')
  const [sort, setSort] = useState<Sort>('votes')
  const [busyId, setBusyId] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [highlightId, setHighlightId] = useState<string | null>(null)
  const cardRefs = useRef<Map<string, HTMLElement>>(new Map())

  const flash = useCallback((m: string) => {
    setToast(m)
    setTimeout(() => setToast(null), 3500)
  }, [])

  // Refresh with this device's vote state + live counts.
  useEffect(() => {
    let cancelled = false
    fetch('/api/christmas/entries', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (cancelled || !d) return
        setEntries(d.entries)
        setVotedIds(new Set(d.votedIds))
        setState(d.state)
      })
      .catch(() => {})
    const id = new URLSearchParams(window.location.search).get('home')
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (id) setSelectedId(id)
    return () => { cancelled = true }
  }, [])

  // A shared link lands on /christmas?home=<id>; bring that house into view and
  // ring it for a few seconds so the visitor sees what the post was about.
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('home')
    if (!id) return
    const el = cardRefs.current.get(id)
    if (!el) return
    el.scrollIntoView({ behavior: 'smooth', block: 'center' })
    setHighlightId(id)
    const t = setTimeout(() => setHighlightId(null), 5000)
    return () => clearTimeout(t)
  }, [entries])

  const select = useCallback((id: string) => {
    setSelectedId(id)
    cardRefs.current.get(id)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }, [])

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    const list = entries.filter((e) => {
      if (category && e.category !== category) return false
      if (!q) return true
      return [e.displayName, e.tagline, e.locationLabel, e.description].some((s) => s?.toLowerCase().includes(q))
    })
    const sorted = [...list]
    if (sort === 'votes') sorted.sort((a, b) => b.votes - a.votes || a.displayName.localeCompare(b.displayName))
    else if (sort === 'newest') sorted.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    else sorted.sort((a, b) => a.displayName.localeCompare(b.displayName))
    return sorted
  }, [entries, query, category, sort])

  const leaders = useMemo(
    () => [...entries].filter((e) => e.votes > 0).sort((a, b) => b.votes - a.votes).slice(0, 3),
    [entries],
  )
  const totalVotes = entries.reduce((n, e) => n + e.votes, 0)

  const castVote = useCallback(
    async (entryId: string) => {
      setBusyId(entryId)
      try {
        const res = await fetch('/api/christmas/vote', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ entryId }),
        })
        const data = await res.json().catch(() => ({}))
        if (res.ok || data.alreadyVoted) {
          setVotedIds((s) => new Set(s).add(entryId))
          if (typeof data.votes === 'number') {
            setEntries((list) => list.map((e) => (e.id === entryId ? { ...e, votes: data.votes } : e)))
          }
          flash(res.ok ? 'Vote counted - thanks for spreading the cheer! 🎄' : 'You already voted for this house.')
        } else {
          flash(data.error ?? 'Could not record your vote.')
        }
      } catch {
        flash('Network hiccup - please try again.')
      } finally {
        setBusyId(null)
      }
    },
    [flash],
  )

  // Facebook only for now: the sharer link opens in a popup and carries the
  // contest URL for this house, so the post unfurls with our own OG tags.
  const shareHref = useCallback(
    (e: PublicChristmasEntry) =>
      `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(`https://www.moval.living/christmas?home=${e.id}`)}`,
    [],
  )

  return (
    <div>
      {/* Stats + leaderboard */}
      <div className="grid gap-4 md:grid-cols-[1fr_2fr] mb-6">
        <div className="grid grid-cols-2 gap-3">
          <Stat label="Lit-up homes" value={entries.length} />
          <Stat label="Votes cast" value={totalVotes} />
        </div>
        <div className="rounded-2xl border border-[#e6ddc8] bg-white p-4">
          <div className="flex items-center gap-2 text-[#b3202a] text-sm font-semibold mb-2">
            <Trophy className="w-4 h-4" /> Leaderboard
          </div>
          {leaders.length === 0 ? (
            <p className="text-sm text-[#5d7a6e]">
              {state.votingOpen ? 'No votes yet - be the first to vote!' : `Voting opens ${votingOpensLabel}.`}
            </p>
          ) : (
            <ol className="grid gap-2 sm:grid-cols-3">
              {leaders.map((e, i) => (
                <li key={e.id}>
                  <button onClick={() => select(e.id)} className="w-full text-left rounded-xl bg-[#f2f8f4] hover:bg-[#e6f1ea] px-3 py-2 transition">
                    <span className="text-xs text-[#b3202a]">{['🥇', '🥈', '🥉'][i]} #{i + 1}</span>
                    <span className="block text-sm font-semibold text-[#14342a] truncate">{e.displayName}</span>
                    <span className="text-xs text-[#5d7a6e]">{e.votes} vote{e.votes === 1 ? '' : 's'}</span>
                  </button>
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>

      {/* Controls */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center mb-4">
        <label className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#6c8779]" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search houses or streets…"
            className="w-full rounded-xl bg-white border border-[#e6ddc8] pl-9 pr-3 py-2.5 text-sm text-[#14342a] placeholder:text-[#9aaea3] focus:outline-none focus:ring-2 focus:ring-[#d0342c]/35"
          />
        </label>
        {categories.length > 0 && (
          <select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Category"
            className="rounded-xl bg-white border border-[#e6ddc8] px-3 py-2.5 text-sm text-[#14342a] focus:outline-none focus:ring-2 focus:ring-[#d0342c]/35">
            <option value="">All categories</option>
            {categories.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        )}
        <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Sort"
          className="rounded-xl bg-white border border-[#e6ddc8] px-3 py-2.5 text-sm text-[#14342a] focus:outline-none focus:ring-2 focus:ring-[#d0342c]/35">
          <option value="votes">Most votes</option>
          <option value="newest">Newest</option>
          <option value="name">A-Z</option>
        </select>
      </div>

      {/* Map + list */}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <div className="order-1 lg:order-2 h-[360px] lg:h-[680px] lg:sticky lg:top-24">
          <ChristmasMap entries={visible} selectedId={selectedId} onSelect={select} />
        </div>
        <div className="order-2 lg:order-1 space-y-3 lg:max-h-[680px] lg:overflow-y-auto lg:pr-1">
          {visible.length === 0 && (
            <div className="rounded-2xl border border-dashed border-[#e6ddc8] p-8 text-center text-[#4a6a5c] text-sm">
              {entries.length === 0 ? (
                <>
                  No houses on the map yet - be the first!
                  {submissionsOpen && (
                    <Link href="/christmas/enter" className="mt-3 block font-semibold text-[#b3202a] underline">
                      Add your home
                    </Link>
                  )}
                </>
              ) : 'No houses match your search.'}
            </div>
          )}
          {visible.map((e) => {
            const voted = votedIds.has(e.id)
            const selected = selectedId === e.id
            return (
              <article
                key={e.id}
                ref={(el) => { if (el) cardRefs.current.set(e.id, el); else cardRefs.current.delete(e.id) }}
                className={`rounded-2xl border bg-white overflow-hidden transition ${selected ? 'border-[#d0342c] shadow-[0_10px_30px_rgba(20,52,42,0.13)]' : 'border-[#e6ddc8]'} ${highlightId === e.id ? 'ring-2 ring-[#d0342c] ring-offset-2 ring-offset-[#fffdf6]' : ''}`}
              >
                <button onClick={() => select(e.id)} className="block w-full text-left">
                  {e.photoUrls[0] && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={e.photoUrls[0]} alt={`${e.displayName} Christmas display`} loading="lazy" className="w-full h-48 object-cover" />
                  )}
                </button>
                {selected && e.photoUrls.length > 1 && (
                  <div className="flex gap-2 p-2 bg-[#faf6ec] overflow-x-auto">
                    {e.photoUrls.slice(1).map((u) => (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img key={u} src={u} alt="" loading="lazy" className="h-24 w-auto rounded-lg object-cover" />
                    ))}
                  </div>
                )}
                <div className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="font-christmas text-2xl text-[#14342a] leading-tight">{e.displayName}</h3>
                      {e.tagline && <p className="text-sm text-[#8a6a2f]">{e.tagline}</p>}
                      <p className="mt-1 flex items-center gap-1 text-xs text-[#5d7a6e]">
                        <MapPin className="w-3 h-3 shrink-0" /> {e.locationLabel}
                        {e.category && <span className="ml-2 rounded-full bg-[#f2f8f4] px-2 py-0.5 text-[11px] text-[#2c4a3e]">{e.category}</span>}
                      </p>
                    </div>
                    <div className="text-center shrink-0">
                      <div className="text-2xl font-bold text-[#b3202a] leading-none">{e.votes}</div>
                      <div className="text-[11px] text-[#6c8779]">vote{e.votes === 1 ? '' : 's'}</div>
                    </div>
                  </div>
                  {selected && e.description && <p className="mt-3 text-sm text-[#3a5748] whitespace-pre-line">{e.description}</p>}
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    {state.votingOpen ? (
                      <button
                        onClick={() => castVote(e.id)}
                        disabled={voted || busyId === e.id}
                        className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-semibold transition ${voted ? 'bg-[#f2f8f4] text-[#2c4a3e] cursor-default' : 'bg-[#d0342c] hover:bg-[#e04a41] text-white'} disabled:opacity-70`}
                      >
                        {voted ? <><Check className="w-4 h-4" /> Voted</> : busyId === e.id ? 'Voting…' : '🎄 Vote'}
                      </button>
                    ) : (
                      <span className="text-xs text-[#5d7a6e]">
                        {state.phase === 'closed' ? 'Voting has closed' : `Voting opens ${votingOpensLabel}`}
                      </span>
                    )}
                    {e.latitude != null && e.longitude != null && (
                      <a
                        href={`https://www.google.com/maps/dir/?api=1&destination=${e.latitude},${e.longitude}`}
                        target="_blank" rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[#e6ddc8] px-3 py-2 text-sm text-[#2c4a3e] hover:bg-[#f2f8f4]"
                      >
                        <Navigation className="w-4 h-4" /> Directions
                      </a>
                    )}
                    <a
                      href={shareHref(e)}
                      target="_blank"
                      rel="noopener noreferrer"
                      title="Share this house on Facebook"
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#e6ddc8] px-3 py-2 text-sm text-[#2c4a3e] hover:bg-[#f2f8f4]"
                    >
                      <Share2 className="w-4 h-4" /> Share on Facebook
                    </a>
                  </div>
                  {!e.exactAddress && (
                    <p className="mt-2 text-[11px] text-[#83998d]">Pin is approximate to protect the family&apos;s privacy.</p>
                  )}
                </div>
              </article>
            )
          })}
        </div>
      </div>

      {toast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 rounded-full bg-[#14342a] text-white px-5 py-2.5 text-sm font-semibold shadow-lg" role="status">
          {toast}
        </div>
      )}
    </div>
  )
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-2xl border border-[#e6ddc8] bg-white p-4">
      <div className="text-3xl font-bold text-[#b3202a]">{value.toLocaleString()}</div>
      <div className="text-xs text-[#5d7a6e] mt-1">{label}</div>
    </div>
  )
}
