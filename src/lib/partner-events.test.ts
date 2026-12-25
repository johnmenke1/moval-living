import { describe, expect, it } from 'vitest'
import { effectiveEventTier, isPartnerEvent } from './partner-events'

const partner = (tier: string, extra: Record<string, unknown> = {}) => ({ tier, status: 'APPROVED', isExpertPartner: false, ...extra })

describe('isPartnerEvent', () => {
  it('is true for events hosted by a Showcase or Expert Partner', () => {
    expect(isPartnerEvent({ business: partner('SHOWCASE_PARTNER') })).toBe(true)
    expect(isPartnerEvent({ business: partner('EXPERT_PARTNER') })).toBe(true)
  })

  it('is true for a manually flagged Expert Partner on the Free tier', () => {
    expect(isPartnerEvent({ business: partner('FREE', { isExpertPartner: true }) })).toBe(true)
  })

  it('is false for Featured, Free, no business, or a business that is not approved', () => {
    expect(isPartnerEvent({ business: partner('FEATURED') })).toBe(false)
    expect(isPartnerEvent({ business: partner('FREE') })).toBe(false)
    expect(isPartnerEvent({ business: null })).toBe(false)
    expect(isPartnerEvent({})).toBe(false)
    expect(isPartnerEvent({ business: partner('SHOWCASE_PARTNER', { status: 'PENDING' }) })).toBe(false)
    expect(isPartnerEvent({ business: partner('SHOWCASE_PARTNER', { status: 'ARCHIVED' }) })).toBe(false)
  })
})

describe('effectiveEventTier', () => {
  it('ranks a Partner event as an Honorable Mention', () => {
    expect(effectiveEventTier({ tier: 'STANDARD', business: partner('SHOWCASE_PARTNER') })).toBe('HONORABLE_MENTION')
  })

  it('never overrides a HERO event', () => {
    expect(effectiveEventTier({ tier: 'HERO', business: partner('EXPERT_PARTNER') })).toBe('HERO')
    expect(effectiveEventTier({ tier: 'HERO', business: null })).toBe('HERO')
  })

  it('leaves an existing Honorable Mention and ordinary events alone', () => {
    expect(effectiveEventTier({ tier: 'HONORABLE_MENTION', business: null })).toBe('HONORABLE_MENTION')
    expect(effectiveEventTier({ tier: 'STANDARD', business: null })).toBe('STANDARD')
    expect(effectiveEventTier({ tier: 'STANDARD', business: partner('FEATURED') })).toBe('STANDARD')
  })
})
