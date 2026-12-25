import Link from 'next/link'
import { Calendar, MapPin } from 'lucide-react'

export type BusinessEventItem = {
  id: string
  slug: string
  title: string
  startsAt: Date
  venueName: string | null
  isFree: boolean
  priceText: string | null
}

const TZ = 'America/Los_Angeles'

const when = (d: Date) =>
  d.toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: TZ })

/** "Upcoming events" block for a business page. Renders nothing when there are none. */
export function BusinessUpcomingEvents({ events, businessName }: { events: BusinessEventItem[]; businessName: string }) {
  if (events.length === 0) return null
  return (
    <div data-testid="business-events" className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6 md:p-8">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-2">
        <h2 className="flex items-center gap-2 text-xl font-bold text-text">
          <Calendar className="h-5 w-5 text-primary" aria-hidden />
          Upcoming events at {businessName}
        </h2>
        <Link href="/events" className="text-sm font-semibold text-primary hover:underline">All events</Link>
      </div>
      <ul className="divide-y divide-slate-100">
        {events.map((e) => (
          <li key={e.id}>
            <Link href={`/events/${e.slug}`} className="group flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="font-semibold text-text group-hover:text-primary">{e.title}</p>
                <p className="text-sm text-text-secondary">{when(e.startsAt)}</p>
                {e.venueName && (
                  <p className="flex items-center gap-1 text-xs text-text-secondary">
                    <MapPin className="h-3 w-3" aria-hidden /> {e.venueName}
                  </p>
                )}
              </div>
              {(e.priceText || e.isFree) && (
                <span className="shrink-0 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-text">
                  {e.priceText || 'Free'}
                </span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}
