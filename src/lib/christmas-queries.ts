import { desc, eq, or, sql } from 'drizzle-orm'
import { db, christmasEntry, christmasVote } from '@/db'

/** The only shape the public ever sees - no contact info, no exact address unless opted in. */
export interface PublicChristmasEntry {
  id: string
  displayName: string
  tagline: string | null
  description: string | null
  category: string | null
  photoUrls: string[]
  latitude: number | null
  longitude: number | null
  locationLabel: string | null
  exactAddress: boolean
  votes: number
  createdAt: string
}

export async function getPublicEntries(): Promise<PublicChristmasEntry[]> {
  const rows = await db
    .select({
      id: christmasEntry.id,
      displayName: christmasEntry.displayName,
      tagline: christmasEntry.tagline,
      description: christmasEntry.description,
      category: christmasEntry.category,
      photoUrls: christmasEntry.photoUrls,
      latitude: christmasEntry.publicLatitude,
      longitude: christmasEntry.publicLongitude,
      locationLabel: christmasEntry.locationLabel,
      exactAddress: christmasEntry.showExactAddress,
      createdAt: christmasEntry.createdAt,
      votes: sql<number>`(select count(*)::int from "ChristmasVote" v where v."entryId" = "ChristmasEntry"."id")`,
    })
    .from(christmasEntry)
    .where(eq(christmasEntry.status, 'APPROVED'))
    .orderBy(desc(christmasEntry.createdAt))

  return rows.map((r) => ({
    ...r,
    displayName: r.displayName ?? 'A mystery house',
    createdAt: r.createdAt.toISOString(),
  }))
}

/** Entry ids this device / network has already voted for. */
export async function getVotedEntryIds(deviceId: string | null, ipHash: string | null): Promise<string[]> {
  const conds = []
  if (deviceId) conds.push(eq(christmasVote.deviceId, deviceId))
  if (ipHash) conds.push(eq(christmasVote.ipHash, ipHash))
  if (conds.length === 0) return []
  const rows = await db
    .select({ entryId: christmasVote.entryId })
    .from(christmasVote)
    .where(or(...conds))
  return Array.from(new Set(rows.map((r) => r.entryId)))
}

export async function countVotes(entryId: string): Promise<number> {
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(christmasVote)
    .where(eq(christmasVote.entryId, entryId))
  return row?.n ?? 0
}
