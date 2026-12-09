import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { eq } from 'drizzle-orm'
import { db, christmasEntry } from '@/db'
import { isUniqueViolation } from '@/db/errors'
import { put } from '@/lib/storage'
import { sendEmail } from '@/lib/email'
import {
  CHRISTMAS_CONFIG,
  DEVICE_COOKIE,
  addressKey,
  clientIp,
  geocodeAddress,
  getContestState,
  hashIp,
  insideMorenoValleyArea,
  publicLocationFor,
  readDeviceCookie,
} from '@/lib/christmas'
import { getPublicEntries, getVotedEntryIds } from '@/lib/christmas-queries'

export const dynamic = 'force-dynamic'

// GET /api/christmas/entries - published homes + vote counts + what this device voted for.
export async function GET(req: NextRequest) {
  const ip = clientIp(req.headers)
  const [entries, deviceId, ipHash] = await Promise.all([
    getPublicEntries(),
    readDeviceCookie(req.cookies.get(DEVICE_COOKIE)?.value),
    ip === 'unknown' ? Promise.resolve(null) : hashIp(ip),
  ])
  const votedIds = await getVotedEntryIds(deviceId, ipHash)
  const res = NextResponse.json({ entries, votedIds, state: getContestState() })
  res.headers.set('Cache-Control', 'private, no-store')
  return res
}

const fieldsSchema = z.object({
  // Only streetAddress is required; everything else is collected best-effort.
  displayName: z.string().trim().max(80).optional().or(z.literal('')),
  tagline: z.string().trim().max(120).optional().or(z.literal('')),
  description: z.string().trim().max(800).optional().or(z.literal('')),
  category: z.string().trim().max(60).optional().or(z.literal('')),
  contactName: z.string().trim().min(2).max(120).optional().or(z.literal('')),
  contactEmail: z.string().trim().email().max(320).optional().or(z.literal('')),
  contactPhone: z.string().trim().max(40).optional().or(z.literal('')),
  streetAddress: z.string().trim().min(5).max(160),
  zip: z.string().trim().regex(/^\d{5}$/, 'Use a 5-digit ZIP').optional().or(z.literal('')),
  showExactAddress: z.enum(['true', 'false']).default('false'),
  website: z.string().max(500).optional(), // honeypot - must stay empty
})

const ALLOWED_TYPES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
}

const DUPLICATE_MESSAGE = 'That address is already on the map! One entry per house.'

export async function POST(req: NextRequest) {
  try {
    return await handlePost(req)
  } catch (err) {
    const chain: { name?: string; message: string; code?: string; stack?: string }[] = []
    let cur: unknown = err
    let depth = 0
    while (cur && depth < 5) {
      const e = cur as { name?: string; message?: string; code?: unknown; cause?: unknown; stack?: string }
      chain.push({
        name: e.name,
        message: e.message ?? '(no message)',
        code: typeof e.code === 'string' ? e.code : undefined,
        stack: e.stack?.split('\n').slice(0, 5).join('\n'),
      })
      cur = e.cause
      depth += 1
    }
    console.error('[christmas] unhandled POST error chain:', JSON.stringify(chain, null, 2))
    const topMsg = err instanceof Error ? err.message : 'Unknown error'
    return NextResponse.json({ error: `Server error while processing your entry: ${topMsg}` }, { status: 500 })
  }
}

async function findExistingEntry(key: string): Promise<{ id: string } | null> {
  try {
    return (
      (await db.query.christmasEntry.findFirst({
        where: eq(christmasEntry.addressKey, key),
        columns: { id: true },
      })) ?? null
    )
  } catch (err) {
    // Fall through to the unique index, which still rejects duplicates at INSERT.
    console.warn('[christmas] address-uniqueness precheck failed; relying on DB unique index', err)
    return null
  }
}

async function handlePost(req: NextRequest) {
  const state = getContestState()
  if (!state.submissionsOpen) {
    return NextResponse.json({ error: 'Entries are not being accepted right now.' }, { status: 403 })
  }

  let form: FormData
  try {
    form = await req.formData()
  } catch {
    return NextResponse.json({ error: 'Invalid form data' }, { status: 400 })
  }

  const raw: Record<string, string> = {}
  for (const [k, v] of form.entries()) if (typeof v === 'string') raw[k] = v
  const parsed = fieldsSchema.safeParse(raw)
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Validation failed', issues: parsed.error.issues },
      { status: 400 },
    )
  }
  const f = parsed.data

  // Honeypot - pretend success (bots only; a human never sees this field).
  if (f.website) return NextResponse.json({ ok: true })

  const files = form.getAll('photos').filter((v): v is File => typeof v !== 'string' && v.size > 0)
  if (files.length > CHRISTMAS_CONFIG.maxPhotos) {
    return NextResponse.json({ error: `Up to ${CHRISTMAS_CONFIG.maxPhotos} photos please.` }, { status: 400 })
  }
  for (const file of files) {
    if (!ALLOWED_TYPES[file.type]) {
      return NextResponse.json({ error: 'Photos must be JPG, PNG or WebP.' }, { status: 400 })
    }
    if (file.size > CHRISTMAS_CONFIG.maxPhotoBytes) {
      return NextResponse.json({ error: 'Each photo must be under 10 MB.' }, { status: 400 })
    }
  }

  const ip = clientIp(req.headers)
  const ipHash = ip === 'unknown' ? null : await hashIp(ip)

  // The one and only gate: one entry per house.
  const key = addressKey(f.streetAddress, f.zip || null)
  const existing = await findExistingEntry(key)
  if (existing) {
    return NextResponse.json({ error: DUPLICATE_MESSAGE, code: 'duplicate', id: existing.id }, { status: 409 })
  }

  const city = 'Moreno Valley'
  const geo = await geocodeAddress(f.streetAddress, city, f.zip || null)
  const showExact = f.showExactAddress === 'true'
  const pub = geo ? publicLocationFor(geo.lat, geo.lng, f.streetAddress, showExact) : null

  // Upload photos (after validation, so rejected submissions leave nothing behind).
  const photoUrls: string[] = []
  const stamp = Date.now()
  for (let i = 0; i < files.length; i++) {
    const file = files[i]
    const blob = await put(`christmas/${new Date().getFullYear()}/${stamp}-${i}.${ALLOWED_TYPES[file.type]}`, file, {
      contentType: file.type,
      addRandomSuffix: true,
      access: 'public',
    })
    photoUrls.push(blob.url)
  }

  const now = new Date()
  let created
  try {
    ;[created] = await db
      .insert(christmasEntry)
      .values({
        displayName: f.displayName || null,
        tagline: f.tagline || null,
        description: f.description || null,
        category: f.category || null,
        contactName: f.contactName || null,
        contactEmail: f.contactEmail ? f.contactEmail.toLowerCase() : null,
        contactPhone: f.contactPhone || null,
        streetAddress: f.streetAddress,
        city,
        zip: f.zip || null,
        addressKey: key,
        latitude: geo?.lat ?? null,
        longitude: geo?.lng ?? null,
        showExactAddress: showExact,
        publicLatitude: pub?.publicLatitude ?? null,
        publicLongitude: pub?.publicLongitude ?? null,
        locationLabel: pub?.locationLabel ?? null,
        photoUrls,
        // No approval queue: publish immediately.
        status: 'APPROVED',
        approvedAt: now,
        ipHash,
      })
      .returning({ id: christmasEntry.id })
  } catch (err) {
    if (isUniqueViolation(err)) {
      return NextResponse.json({ error: DUPLICATE_MESSAGE, code: 'duplicate' }, { status: 409 })
    }
    const chain: { name?: string; message: string; code?: string }[] = []
    let cur: unknown = err
    let depth = 0
    while (cur && depth < 5) {
      const e = cur as { name?: string; message?: string; code?: unknown; cause?: unknown }
      chain.push({
        name: e.name,
        message: e.message ?? '(no message)',
        code: typeof e.code === 'string' ? e.code : undefined,
      })
      cur = e.cause
      depth += 1
    }
    console.error('[christmas] insert failed chain:', JSON.stringify(chain, null, 2))
    return NextResponse.json({ error: 'Could not save your entry. Please try again.' }, { status: 500 })
  }

  // Best-effort heads-up to Johnny - never blocks the response, never gates the entry.
  const adminTo = process.env.ADMIN_NOTIFY_EMAIL
  if (adminTo) {
    const outside = geo && !insideMorenoValleyArea(geo.lat, geo.lng)
    const contact = f.contactName || f.contactEmail
      ? `By ${f.contactName || 'Anonymous'}${f.contactEmail ? ` <${f.contactEmail}>` : ''}\n`
      : ''
    await Promise.race([
      sendEmail({
        to: adminTo,
        subject: `New Christmas Lights entry: ${f.displayName || 'Anonymous home'}`,
        text: `${f.displayName || 'Anonymous home'}\n${f.streetAddress}, ${city}\n${contact}${geo ? '' : 'NO PIN - geocoding failed, house is in the list but not on the map.\n'}${outside ? 'WARNING: address resolves outside the Moreno Valley area.\n' : ''}Live now (auto-published): https://www.moval.living/christmas`,
        html: `<p><strong>${escapeHtml(f.displayName || 'Anonymous home')}</strong><br>${escapeHtml(f.streetAddress)}, ${city}</p>${geo ? '' : '<p><strong>No pin - geocoding failed.</strong></p>'}${outside ? '<p><strong>Address resolves outside the Moreno Valley area.</strong></p>' : ''}<p><a href="https://www.moval.living/christmas">View the map</a></p>`,
      }).catch((e) => console.warn('[christmas] admin email failed', e)),
      new Promise((resolve) => setTimeout(resolve, 5000)),
    ])
  }

  return NextResponse.json({ ok: true, id: created.id, pinned: !!geo })
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
}
