import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { and, eq, or } from 'drizzle-orm'
import { db, christmasEntry, christmasVote } from '@/db'
import {
  DEVICE_COOKIE,
  clientIp,
  getContestState,
  hashIp,
  mintDeviceCookie,
  readDeviceCookie,
} from '@/lib/christmas'
import { countVotes } from '@/lib/christmas-queries'

export const dynamic = 'force-dynamic'

const bodySchema = z.object({
  entryId: z.string().min(1).max(64),
})

/**
 * One vote per home per device AND per network (both unique-indexed in the DB,
 * so concurrent requests cannot double-count). No CAPTCHA: the signed device
 * cookie is minted on first vote.
 */
export async function POST(req: NextRequest) {
  if (!getContestState().votingOpen) {
    return NextResponse.json({ error: 'Voting is not open right now.' }, { status: 403 })
  }

  let body: unknown
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }
  const parsed = bodySchema.safeParse(body)
  if (!parsed.success) return NextResponse.json({ error: 'Invalid request' }, { status: 400 })
  const { entryId } = parsed.data

  const ip = clientIp(req.headers)
  if (ip === 'unknown') return NextResponse.json({ error: 'Could not verify your connection.' }, { status: 400 })

  let deviceId = await readDeviceCookie(req.cookies.get(DEVICE_COOKIE)?.value)
  let newCookie: string | null = null
  if (!deviceId) {
    const minted = await mintDeviceCookie()
    deviceId = minted.id
    newCookie = minted.value
  }
  const ipHash = await hashIp(ip)

  const entry = await db.query.christmasEntry.findFirst({
    where: and(eq(christmasEntry.id, entryId), eq(christmasEntry.status, 'APPROVED')),
    columns: { id: true },
  })
  if (!entry) return NextResponse.json({ error: 'Home not found.' }, { status: 404 })

  const prior = await db.query.christmasVote.findFirst({
    where: and(eq(christmasVote.entryId, entryId), or(eq(christmasVote.deviceId, deviceId), eq(christmasVote.ipHash, ipHash))),
    columns: { id: true },
  })

  let counted = false
  if (!prior) {
    const inserted = await db
      .insert(christmasVote)
      .values({ entryId, ipHash, deviceId })
      .onConflictDoNothing()
      .returning({ id: christmasVote.id })
    counted = inserted.length > 0
  }

  const votes = await countVotes(entryId)
  const res = NextResponse.json(
    counted ? { ok: true, votes } : { ok: false, alreadyVoted: true, votes, error: 'You already voted for this home.' },
    { status: counted ? 200 : 409 },
  )
  if (newCookie) {
    res.cookies.set(DEVICE_COOKIE, newCookie, {
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24 * 60,
    })
  }
  return res
}
