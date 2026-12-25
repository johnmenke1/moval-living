import { isPartnerBusiness } from './tiers'

/** The parts of a linked business needed to decide whether an event is a Partner event. */
export type PartnerBusinessLike = {
  tier?: string | null
  isExpertPartner?: boolean | null
  status?: string | null
}

/**
 * A Partner event is an event hosted by an approved Showcase Partner or Expert Partner business
 * (the event's businessId points at it). Events with no business, or a business on a lower tier,
 * are not Partner events.
 */
export function isPartnerEvent(e: { business?: PartnerBusinessLike | null }): boolean {
  const b = e.business
  return Boolean(b) && (b!.status === undefined || b!.status === null || b!.status === 'APPROVED') && isPartnerBusiness(b!)
}

export type EffectiveEventTier = 'HERO' | 'HONORABLE_MENTION' | 'STANDARD'

/**
 * Where an event sits on /events. A Partner event is ranked as an Honorable Mention, but it never
 * replaces a HERO: a HERO event stays HERO, and an event an admin already made Honorable Mention
 * stays Honorable Mention.
 */
export function effectiveEventTier(e: {
  tier: string
  business?: PartnerBusinessLike | null
}): EffectiveEventTier {
  if (e.tier === 'HERO') return 'HERO'
  if (e.tier === 'HONORABLE_MENTION' || isPartnerEvent(e)) return 'HONORABLE_MENTION'
  return 'STANDARD'
}
