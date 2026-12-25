import { and, eq, inArray, or } from 'drizzle-orm'
import { db, business } from '@/db'
import { PARTNER_TIERS } from './tiers'

/** SQL condition: approved businesses on a partner tier, or manually flagged Expert Partners. */
export const partnerBusinessCondition = () =>
  and(
    eq(business.status, 'APPROVED'),
    or(inArray(business.tier, [...PARTNER_TIERS]), eq(business.isExpertPartner, true)),
  )

/** Subquery of partner business ids, for `inArray(event.businessId, partnerBusinessIds())`. */
export const partnerBusinessIds = () =>
  db.select({ id: business.id }).from(business).where(partnerBusinessCondition())
