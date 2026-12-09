import Link from 'next/link'
import type { Metadata } from 'next'
import { CHRISTMAS_CONFIG, getContestState } from '@/lib/christmas'
import { ChristmasEnterForm } from '@/components/christmas/ChristmasEnterForm'

export const metadata: Metadata = {
  title: 'Add Your Home - MoVal Christmas Lights',
  description:
    "Put your decorated home on Moreno Valley's Christmas lights map, presented by American Legion Post 574. No account, no approval - live in under a minute.",
  alternates: { canonical: 'https://www.moval.living/christmas/enter' },
}

export const dynamic = 'force-dynamic'

export default function EnterPage() {
  const state = getContestState()
  const c = CHRISTMAS_CONFIG
  const close = new Date(c.submissionsClose).toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'America/Los_Angeles' })
  return (
    <main className="mx-auto w-full max-w-3xl px-4 sm:px-6 lg:px-8 py-10">
      <Link href="/christmas" className="text-sm text-[#4a6a5c] hover:text-[#b3202a]">← Back to the map</Link>
      <h1 className="font-christmas text-5xl text-[#b3202a] mt-3">Add your Christmas house</h1>
      <p className="mt-2 text-[#3a5748]">
        Show off your decorations to all of Moreno Valley. Entries close {close}, and your house appears on the map the
        moment you submit it - no approval needed. Presented by {c.host}.
      </p>
      {state.submissionsOpen ? (
        <ChristmasEnterForm categories={c.categories} maxPhotos={c.maxPhotos} />
      ) : (
        <div className="mt-8 rounded-2xl border border-[#e6ddc8] bg-white p-6 text-[#2c4a3e]">
          {state.phase === 'upcoming' ? 'Entries have not opened yet - check back soon!' : 'Entries are closed for this year. Thanks to everyone who took part!'}
        </div>
      )}
    </main>
  )
}
