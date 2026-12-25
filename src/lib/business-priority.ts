/**
 * Business sort priority used by the homepage and the search/category
 * pages so listings appear in a consistent, curated order.
 *
 * The homepage applies this AFTER filtering to only elevated listings
 * (FEATURED / SHOWCASE_PARTNER / EXPERT_PARTNER tier + BestOf winners). The search and
 * category pages apply this to ALL approved businesses so the same
 * hierarchy holds end-to-end — visitors always see Expert Partners
 * first, then BestOf+Featured/EP, then Featured/EP only, then BestOf
 * only, then everything else.
 *
 * Within a tier the caller is expected to apply a secondary sort
 * (newest first, rating, name, etc.) — `compareBusinesses` does that
 * secondary sort by createdAt desc.
 */

import { isPaidTier } from './tiers'

export interface PriorityBusiness {
  tier: string
  isBestOfWinner: boolean
  isExpertPartner: boolean
  isNominated?: boolean
  createdAt?: Date | string
}

/** Lower = higher priority. Tiers:
 *   0 = Expert Partner (any combination — EP wins outright)
 *   1 = Showcase Partner (any combination — beats Featured)
 *   2 = Best Of + Featured
 *   3 = Featured only — no BestOf
 *   4 = Best Of only — no paid tier
 *   5 = Nominated (BestOfNominee, not winner) — no paid tier
 *   6 = everything else (regular FREE listings) */
export function businessPriority(b: PriorityBusiness): number {
  if (b.isExpertPartner || b.tier === 'EXPERT_PARTNER') return 0
  if (b.tier === 'SHOWCASE_PARTNER') return 1
  const elevated = isPaidTier(b.tier)
  const isNominated = b.isNominated === true
  if (b.isBestOfWinner && elevated) return 2
  if (elevated) return 3
  if (b.isBestOfWinner) return 4
  if (isNominated) return 5
  return 6
}

/**
 * Compare two businesses by priority tier, then by createdAt desc as a
 * stable secondary sort. Use with Array.prototype.sort.
 */
export function compareBusinesses<T extends PriorityBusiness>(a: T, b: T): number {
  const diff = businessPriority(a) - businessPriority(b)
  if (diff !== 0) return diff
  // Within a tier, keep most recent first. Defensive: createdAt may be a
  // string (Prisma with certain drivers) or a Date.
  const at = a.createdAt instanceof Date ? a.createdAt.getTime() : new Date(a.createdAt ?? 0).getTime()
  const bt = b.createdAt instanceof Date ? b.createdAt.getTime() : new Date(b.createdAt ?? 0).getTime()
  return bt - at
}

/** Search-results priority (verified 2026-08-16): Expert Partner and
 * Featured/EP tier still lead, but BestOf is demoted *below* Featured-only
 * (instead of sitting above it, as on the homepage). The rationale per
 * Johnny: on /search, the visitor is browsing → Featured is the "paid
 * spotlight" tier, so it should rank above the editorial "Best Of" badge
 * when the two aren't combined. Use this on /search only.
 *
 *   0 = Expert Partner (any combination — EP wins outright)
 *   1 = Showcase Partner (any combination — beats Featured)
 *   2 = Featured tier (BestOf+Featured combined also sits here, so a
 *       Featured BestOf winner doesn't fall behind a Featured-only listing)
 *   3 = Best Of only — no paid tier, no EP flag
 *   4 = everything else (regular FREE listings)
 *
 * Within a tier the secondary sort is alphabetical by name. The SAME
 * function is also used as the within-grouping sort on /search, so a
 * category section reads: EP → Featured → BestOf → Free, each tier A→Z. */
export function compareBusinessesForSearch<T extends PriorityBusiness & { name: string }>(a: T, b: T): number {
  const searchPriority = (x: T): number => {
    if (x.isExpertPartner || x.tier === 'EXPERT_PARTNER') return 0
    if (x.tier === 'SHOWCASE_PARTNER') return 1
    if (isPaidTier(x.tier)) return 2
    if (x.isBestOfWinner) return 3
    return 4
  }
  const pa = searchPriority(a)
  const pb = searchPriority(b)
  if (pa !== pb) return pa - pb
  return a.name.localeCompare(b.name)
}
