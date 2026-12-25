import { BadgeCheck } from 'lucide-react'

/** "Partner" pill shown on events hosted by a Showcase Partner or Expert Partner. */
export default function PartnerBadge({ className = '' }: { className?: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full bg-sky-700 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-white ${className}`}
      title="Hosted by a MoVal Living Partner business"
    >
      <BadgeCheck className="h-3 w-3" aria-hidden />
      Partner
    </span>
  )
}
