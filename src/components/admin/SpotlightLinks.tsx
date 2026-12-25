'use client'

import { useEffect, useState } from 'react'
import { Loader2, X } from 'lucide-react'

export type SpotlightLinkValue = {
  businessId: string
  businessName: string
  eventId: string
  eventTitle: string
}

type BusinessHit = { id: string; name: string; slug: string; city: string | null }
type EventHit = { id: string; title: string; startsAt: string }

/**
 * Admin pickers for a Business Spotlight: the business it is about and the event it promotes.
 * Both are optional. Pick the business first and its events are listed; the event can also be
 * found by title on its own.
 */
export default function SpotlightLinks({
  value,
  onChange,
}: {
  value: SpotlightLinkValue
  onChange: (next: SpotlightLinkValue) => void
}) {
  const [bizQuery, setBizQuery] = useState('')
  const [bizHits, setBizHits] = useState<BusinessHit[]>([])
  const [bizLoading, setBizLoading] = useState(false)
  const [eventQuery, setEventQuery] = useState('')
  const [eventHits, setEventHits] = useState<EventHit[]>([])
  const [eventLoading, setEventLoading] = useState(false)

  // Business search (debounced).
  useEffect(() => {
    const q = bizQuery.trim()
    if (!q || value.businessId) return
    const t = setTimeout(async () => {
      setBizLoading(true)
      try {
        const res = await fetch(`/api/admin/businesses/search?q=${encodeURIComponent(q)}`)
        const data = (await res.json().catch(() => ({}))) as { businesses?: BusinessHit[] }
        setBizHits(data.businesses ?? [])
      } finally {
        setBizLoading(false)
      }
    }, 250)
    return () => clearTimeout(t)
  }, [bizQuery, value.businessId])

  // Events: this business's events when one is chosen, otherwise a title search.
  useEffect(() => {
    if (value.eventId) return
    const q = eventQuery.trim()
    if (!value.businessId && !q) return
    const t = setTimeout(async () => {
      setEventLoading(true)
      try {
        const params = new URLSearchParams()
        if (value.businessId) params.set('businessId', value.businessId)
        if (q) params.set('q', q)
        const res = await fetch(`/api/admin/events/lookup?${params.toString()}`)
        const data = (await res.json().catch(() => ({}))) as { events?: EventHit[] }
        setEventHits(data.events ?? [])
      } finally {
        setEventLoading(false)
      }
    }, 250)
    return () => clearTimeout(t)
  }, [eventQuery, value.businessId, value.eventId])

  // Hits are only shown while their picker is active, so stale results never linger after a clear.
  const showBizHits = !value.businessId && bizQuery.trim() !== '' && bizHits.length > 0
  const showEventHits = !value.eventId && (!!value.businessId || eventQuery.trim() !== '') && eventHits.length > 0

  const fmt = (iso: string) =>
    new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'America/Los_Angeles' })

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      <div>
        <label className="block text-sm font-semibold text-text mb-1.5">Business <span className="font-normal text-text-secondary">(optional)</span></label>
        {value.businessId ? (
          <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm">
            <span className="font-medium text-text">{value.businessName || value.businessId}</span>
            <button
              type="button"
              onClick={() => onChange({ ...value, businessId: '', businessName: '' })}
              className="text-slate-500 hover:text-red-600"
              aria-label="Remove business link"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <div className="relative">
            <input
              type="text"
              value={bizQuery}
              onChange={(e) => setBizQuery(e.target.value)}
              placeholder="Search businesses by name"
              className="input"
            />
            {bizLoading && <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-slate-400" />}
            {showBizHits && (
              <ul className="absolute z-20 mt-1 max-h-56 w-full overflow-auto rounded-lg border border-slate-200 bg-white shadow-lg">
                {bizHits.map((b) => (
                  <li key={b.id}>
                    <button
                      type="button"
                      onClick={() => { onChange({ ...value, businessId: b.id, businessName: b.name }); setBizQuery(''); setBizHits([]) }}
                      className="block w-full px-3 py-2 text-left text-sm hover:bg-slate-50"
                    >
                      {b.name}{b.city ? <span className="text-text-secondary"> · {b.city}</span> : null}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        <p className="mt-1 text-xs text-text-secondary">The spotlight shows on this business&apos;s page, and on its home page card if it is a Partner.</p>
      </div>

      <div>
        <label className="block text-sm font-semibold text-text mb-1.5">Event <span className="font-normal text-text-secondary">(optional)</span></label>
        {value.eventId ? (
          <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm">
            <span className="font-medium text-text">{value.eventTitle || value.eventId}</span>
            <button
              type="button"
              onClick={() => onChange({ ...value, eventId: '', eventTitle: '' })}
              className="text-slate-500 hover:text-red-600"
              aria-label="Remove event link"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <div className="relative">
            <input
              type="text"
              value={eventQuery}
              onChange={(e) => setEventQuery(e.target.value)}
              placeholder={value.businessId ? 'Pick below or filter by title' : 'Search events by title'}
              className="input"
            />
            {eventLoading && <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-slate-400" />}
            {showEventHits && (
              <ul className="absolute z-10 mt-1 max-h-56 w-full overflow-auto rounded-lg border border-slate-200 bg-white shadow-lg">
                {eventHits.map((ev) => (
                  <li key={ev.id}>
                    <button
                      type="button"
                      onClick={() => { onChange({ ...value, eventId: ev.id, eventTitle: ev.title }); setEventQuery(''); setEventHits([]) }}
                      className="block w-full px-3 py-2 text-left text-sm hover:bg-slate-50"
                    >
                      {ev.title}<span className="text-text-secondary"> · {fmt(ev.startsAt)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        <p className="mt-1 text-xs text-text-secondary">The spotlight shows on this event&apos;s page and on the home page card for that event.</p>
      </div>
    </div>
  )
}
