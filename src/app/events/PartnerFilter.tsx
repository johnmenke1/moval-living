'use client'

import { useRouter, usePathname, useSearchParams } from 'next/navigation'
import { useCallback } from 'react'

// Single-chip filter next to the language filter. When active (?partner=1) only events hosted
// by a Showcase Partner or Expert Partner business are listed, over the next 90 days.
interface Props {
  active: boolean
}

export default function PartnerFilter({ active }: Props) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()

  const toggle = useCallback(() => {
    const params = new URLSearchParams(searchParams.toString())
    if (active) {
      params.delete('partner')
    } else {
      params.set('partner', '1')
    }
    router.push(`${pathname}?${params.toString()}`)
  }, [router, pathname, searchParams, active])

  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-xs font-semibold uppercase tracking-wider text-text-secondary mr-1">
        Hosts
      </span>
      <button
        onClick={toggle}
        className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-colors ${
          active
            ? 'bg-sky-700 text-white'
            : 'bg-slate-100 text-text-secondary hover:bg-slate-200'
        }`}
        aria-pressed={active}
      >
        Partner events
      </button>
    </div>
  )
}
