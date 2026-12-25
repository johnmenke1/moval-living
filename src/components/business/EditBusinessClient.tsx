'use client'

import { useState, useRef } from 'react'
import Link from 'next/link'
import { isPaidTier, type BusinessTier } from '@/lib/tiers'
import { CheckCircle, ChevronLeft, Loader2, AlertCircle, ImagePlus, X, Star, Link as LinkIcon } from 'lucide-react'

interface Category {
  id: string
  name: string
  slug: string
}

interface Business {
  id: string
  slug: string
  name: string
  tagline: string | null
  description: string
  categoryId: string
  email: string | null
  phone: string | null
  website: string | null
  address: string
  city: string
  state: string
  zip: string
  facebook: string | null
  instagram: string | null
  yelp: string | null
  googleBusiness: string | null
  googleRating: number | null
  googleReviewCount: number | null
  hours: Record<string, { open: string; close: string; closed: boolean }> | null
  // Deal — legacy `hasCoupon` + `coupon` shape kept here only because the
  // form fields below still bind to `coupon*` / `hasCoupon` keys for UX
  // continuity. The actual persistence goes through /api/deals, NOT through
  // these fields — see handleSubmit which reads form.couponHeadline etc.
  // and POSTs/PATCHes /api/deals. The migration to a typed `deal` prop
  // happens in a follow-up; renaming the keys now would touch every input
  // for no functional gain.
  hasCoupon: boolean
  coupon: { headline: string; description: string; code: string | null; expiresAt: string | null; imageUrl?: string | null } | null
  tier: BusinessTier
  logo: string | null
  coverImage: string | null
  photos: string[]
  // "Se Habla Español" — owner-toggleable badge.
  // Chamber affiliations — admin-only, surfaced in this form when
  // isAdmin is true (set by /dashboard/edit/page.tsx for the admin path).
  seHablaEspanol: boolean
  chamberMember: boolean
  hispanicChamberMember: boolean
}

interface Props {
  business: Business
  categories: Category[]
  /** When true, surfaces admin-only chamber affiliation checkboxes. */
  isAdmin?: boolean
}

// Maps Zod field names to human-readable labels for the validation toast.
// Used in handleSubmit when the server returns a fields object.
const FIELD_LABELS: Record<string, string> = {
  name: 'business name',
  tagline: 'tagline',
  description: 'description',
  categoryId: 'category',
  address: 'street address',
  city: 'city',
  state: 'state',
  zip: 'ZIP code',
  phone: 'phone',
  email: 'email',
  website: 'website',
  facebook: 'Facebook URL',
  instagram: 'Instagram URL',
  yelp: 'Yelp URL',
  hours: 'hours',
  // Deal fields were removed from the Business update schema in the
  // migration to the first-class Deal model (see migration
  // 20260915000000_drop_business_coupon). They're now managed via
  // /api/deals with their own validation labels.
  googleRating: 'Google rating',
  googleReviewCount: 'Google review count',
  googleBusiness: 'Google Business ID',
}

export default function EditBusinessClient({ business, categories, isAdmin }: Props) {
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState('')
  // Deal-image upload widget state (mirrors the admin upload pattern).
  const [dealImageUploading, setDealImageUploading] = useState(false)
  const [dealImageError, setDealImageError] = useState('')
  const [dealImageUrlMode, setDealImageUrlMode] = useState(false)

  const handleDealImageUpload = async (file: File) => {
    setDealImageError('')
    setDealImageUploading(true)
    try {
      const fd = new FormData()
      fd.append('file', file)
      fd.append('businessId', business.id)
      const res = await fetch('/api/businesses/upload-deal-image', { method: 'POST', body: fd })
      const data = await res.json()
      if (!res.ok) throw new Error(data?.error || 'Upload failed')
      setForm(prev => ({ ...prev, couponImageUrl: data.url }))
    } catch (err) {
      setDealImageError(err instanceof Error ? err.message : 'Upload failed')
    } finally {
      setDealImageUploading(false)
    }
  }

  const [form, setForm] = useState({
    name: business.name,
    tagline: business.tagline || '',
    categoryId: business.categoryId,
    address: business.address,
    city: business.city,
    state: business.state,
    zip: business.zip,
    phone: business.phone || '',
    email: business.email || '',
    website: business.website || '',
    description: business.description,
    facebook: business.facebook || '',
    instagram: business.instagram || '',
    yelp: business.yelp || '',
    googleRating: business.googleRating ?? '',
    googleReviewCount: business.googleReviewCount ?? '',
    googleBusiness: business.googleBusiness || '',
    // Deal — `hasCoupon` survives as a UI-only toggle; the actual deal
    // row lives in the Deal table and is referenced by `firstDealId`.
    // The shape on `business.coupon` here is sourced from the Deal
    // row by /dashboard/edit/page.tsx (see comment on the page-side
    // `couponShape` mapping) so this form's existing inputs keep working
    // without a refactor.
    hasCoupon: business.hasCoupon,
    couponHeadline: business.coupon?.headline || '',
    couponDescription: business.coupon?.description || '',
    couponCode: business.coupon?.code || '',
    couponExpiresAt: business.coupon?.expiresAt || '',
    couponImageUrl: business.coupon?.imageUrl || '',
    seHablaEspanol: business.seHablaEspanol || false,
    chamberMember: business.chamberMember || false,
    hispanicChamberMember: business.hispanicChamberMember || false,
  })

  // Per-field validation errors from the server
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})

  // Image management
  const [logoUrl, setLogoUrl] = useState<string | null>(business.logo)
  const [coverUrl, setCoverUrl] = useState<string | null>(business.coverImage)
  const [photos, setPhotos] = useState<string[]>(business.photos)
  const [uploading, setUploading] = useState<string | null>(null) // 'logo' | 'cover' | 'photo[N]'
  const [uploadError, setUploadError] = useState('')

  // Deal sync state — refs because the deal id gets updated after the
  // first POST and we don't want a stale re-render to clear it. The
  // page-side `_firstDealId` prop seeds it from the Deal row that was
  // mapped into `business.coupon` for the legacy form shape.
  // (See EditBusinessClient Business.coupon comment — the form fields
  // still bind to `coupon*` keys for backwards compat; only the
  // persistence path is the new Deal model.)
  const firstDealIdRef = useRef<string | null>(
    (business as unknown as { _firstDealId?: string | null })._firstDealId ?? null
  )

  // Featured and every tier above it (Showcase Partner, Expert Partner) get the photo gallery.
  const isFeatured = isPaidTier(business.tier)

  const handleImageUpload = async (file: File, type: 'logo' | 'cover' | 'photo') => {
    setUploadError('')
    setUploading(type)
    try {
      const fd = new FormData()
      fd.append('file', file)
      fd.append('businessId', business.id)
      fd.append('type', type)
      const res = await fetch('/api/upload', { method: 'POST', body: fd })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Upload failed')
      const { url } = data
      if (type === 'logo') setLogoUrl(url)
      else if (type === 'cover') setCoverUrl(url)
      else if (type === 'photo') setPhotos(prev => [...prev, url])
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Upload failed')
    } finally {
      setUploading(null)
    }
  }

  const handleDeletePhoto = async (url: string) => {
    try {
      const res = await fetch(`/api/upload?businessId=${business.id}&url=${encodeURIComponent(url)}`, { method: 'DELETE' })
      if (!res.ok) throw new Error('Delete failed')
      setPhotos(prev => prev.filter(p => p !== url))
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Delete failed')
    }
  }

  const uploadInput = (type: 'logo' | 'cover' | 'photo') => ({
    type: 'file',
    accept: 'image/jpeg,image/png,image/webp,image/gif',
    className: 'hidden',
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0]
      if (file) handleImageUpload(file, type)
      e.target.value = ''
    },
  }) as React.InputHTMLAttributes<HTMLInputElement>

  // Hours — stored as JSON in a hidden field so submit handler can read them.
  // DEFAULT_HOURS is the canonical shape (7 days, open/close as strings,
  // closed as boolean). Used as the seed for normalizeHours() so a partial
  // DB row (e.g. only sun populated) doesn't crash the form.
  const DEFAULT_HOURS: Record<string, { open: string; close: string; closed: boolean }> = {
    mon: { open: '9:00 AM', close: '5:00 PM', closed: false },
    tue: { open: '9:00 AM', close: '5:00 PM', closed: false },
    wed: { open: '9:00 AM', close: '5:00 PM', closed: false },
    thu: { open: '9:00 AM', close: '5:00 PM', closed: false },
    fri: { open: '9:00 AM', close: '5:00 PM', closed: false },
    sat: { open: '9:00 AM', close: '5:00 PM', closed: false },
    sun: { open: '9:00 AM', close: '5:00 PM', closed: true },
  }

  // Coerce an arbitrary hours shape (from DB JSON) into a full 7-day
  // record where every value is the right type. Fixes the 7-Eleven
  // crash: DB stored { sun: { open: '00:00', close: null } } only,
  // which then crashed the render when iterating the missing days.
  function normalizeHours(input: unknown): Record<string, { open: string; close: string; closed: boolean }> {
    const out: Record<string, { open: string; close: string; closed: boolean }> = {}
    for (const day of Object.keys(DEFAULT_HOURS)) {
      const v = (input && typeof input === 'object' ? (input as Record<string, unknown>)[day] : null) as { open?: unknown; close?: unknown; closed?: unknown } | null
      out[day] = {
        open: typeof v?.open === 'string' ? v.open : DEFAULT_HOURS[day].open,
        close: typeof v?.close === 'string' ? v.close : DEFAULT_HOURS[day].close,
        closed: typeof v?.closed === 'boolean' ? v.closed : DEFAULT_HOURS[day].closed,
      }
    }
    return out
  }

  const [hoursJson, setHoursJson] = useState(JSON.stringify(
    normalizeHours(business.hours)
  ))

  const update = (field: string, value: string | boolean) => {
    setForm(prev => ({ ...prev, [field]: value }))
    setSaved(false)
    // Clear field error when user starts editing
    if (field in fieldErrors) {
      setFieldErrors(prev => { const n = { ...prev }; delete n[field]; return n })
    }
  }

  const fieldError = (key: string) => fieldErrors[key]

  // Class for an input that turns red when the server reports a validation
  // error for that field. Use everywhere a field maps to a Zod key, otherwise
  // a failing field stays invisible and the user just sees the toast.
  const errClass = (key: string) =>
    fieldError(key) ? 'border-red-500 ring-1 ring-red-200' : ''

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setError('')

    try {
      const hours = JSON.parse(hoursJson)

      // Step 1 — Update the Business record (no deal fields anymore).
      // The legacy `hasCoupon` + `coupon` JSON fields were dropped along
      // with the Business.coupon column in migration
      // 20260915000000_drop_business_coupon; the deal now lives on its
      // own row in Deal and is managed via /api/deals below.
      const res = await fetch(`/api/businesses/${business.slug}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: form.name,
          tagline: form.tagline || null,
          categoryId: form.categoryId,
          address: form.address,
          city: form.city,
          state: form.state,
          zip: form.zip,
          phone: form.phone || null,
          email: form.email || null,
          website: form.website || null,
          description: form.description,
          facebook: form.facebook || null,
          instagram: form.instagram || null,
          yelp: form.yelp || null,
          hours,
          googleRating: form.googleRating ? Number(form.googleRating) : null,
          googleReviewCount: form.googleReviewCount ? Number(form.googleReviewCount) : null,
          googleBusiness: form.googleBusiness || null,
          seHablaEspanol: form.seHablaEspanol,
          // Chamber fields are admin-only — only include them in the payload
          // when the logged-in user is an admin so a non-admin owner can't
          // smuggle them in via the request body.
          ...(isAdmin && {
            chamberMember: form.chamberMember,
            hispanicChamberMember: form.hispanicChamberMember,
          }),
        }),
      })

      if (!res.ok) {
        const data = await res.json()
        if (data.fields) {
          setFieldErrors(data.fields)
          // Surface the first failing field name in the toast so the user
          // knows where to look. Without this, the toast was just "please
          // fix" and the actual field was only highlighted if its JSX had
          // the red-ring CSS wired up (most didn't).
          const firstField = Object.keys(data.fields)[0]
          const fieldLabel = firstField ? FIELD_LABELS[firstField] || firstField : null
          setError(
            fieldLabel
              ? `Please fix the ${fieldLabel} field.`
              : 'Please fix the highlighted fields.'
          )
        } else {
          throw new Error(data.error || 'Failed to save')
        }
        return
      }

      // Step 2 — Sync the deal to the new Deal table via /api/deals.
      // Three branches: toggle off (delete), new deal (POST), edit
      // existing (PATCH). Each is independent so a deal-side failure
      // doesn't roll back the listing update.
      if (!form.hasCoupon) {
        // Toggle off: delete the existing deal if there was one. No-op
        // if there wasn't (no deal to remove).
        if (firstDealIdRef.current) {
          const del = await fetch(`/api/deals/${firstDealIdRef.current}`, { method: 'DELETE' })
          if (!del.ok) {
            const data = await del.json().catch(() => ({}))
            throw new Error(data.error || 'Failed to remove deal')
          }
        }
      } else if (form.couponHeadline && form.couponHeadline.trim()) {
        const dealPayload = {
          businessId: business.id,
          headline: form.couponHeadline.trim(),
          description: form.couponDescription,
          code: form.couponCode || null,
          imageUrl: form.couponImageUrl || null,
          expiresAt: form.couponExpiresAt
            ? new Date(form.couponExpiresAt).toISOString()
            : null,
          isActive: true,
        }
        const endpoint = firstDealIdRef.current
          ? `/api/deals/${firstDealIdRef.current}`
          : '/api/deals'
        const method = firstDealIdRef.current ? 'PATCH' : 'POST'
        const dealRes = await fetch(endpoint, {
          method,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(dealPayload),
        })
        if (!dealRes.ok) {
          const data = await dealRes.json().catch(() => ({}))
          throw new Error(data.error || 'Failed to save deal')
        }
        // Remember the id we just created/updated so subsequent saves
        // know to PATCH instead of POST.
        const saved = await dealRes.json()
        firstDealIdRef.current = saved.id
      }
      // Toggle on but no headline → treat as "no deal yet", nothing to do.

      // Refresh Google reviews cache if this business has a Google Business ID
      if (business.googleBusiness) {
        fetch(`/api/businesses/${business.slug}/google-reviews?refresh=true`, { cache: 'no-store' })
      }

      setSaved(true)
      setFieldErrors({})
      setTimeout(() => setSaved(false), 3000)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setSaving(false)
    }
  }

  // Re-normalize on every render so partial hoursJson (e.g. mid-edit)
  // can't crash the loop. Cheap (7 keys) and pure.
  const hours = normalizeHours(JSON.parse(hoursJson))
  const dayLabels: Record<string, string> = {
    mon: 'Monday', tue: 'Tuesday', wed: 'Wednesday', thu: 'Thursday',
    fri: 'Friday', sat: 'Saturday', sun: 'Sunday',
  }

  const updateHours = (day: string, field: string, value: string | boolean) => {
    const updated = JSON.parse(hoursJson)
    updated[day] = { ...updated[day], [field]: value }
    setHoursJson(JSON.stringify(updated))
    setSaved(false)
  }

  return (
    <div className="bg-slate-50 min-h-screen">
      {/* Header */}
      <div className="bg-white border-b border-slate-100">
        <div className="container-max py-8">
          <Link href="/dashboard" className="inline-flex items-center gap-1 text-sm text-text-secondary hover:text-primary mb-3 transition-colors">
            <ChevronLeft className="w-4 h-4" /> Back to Dashboard
          </Link>
          <h1 className="text-3xl font-bold text-text mb-1">Edit Listing</h1>
          <p className="text-text-secondary">Update your business information on moval.living</p>
        </div>
      </div>

      <div className="container-max py-8">
        <div className="max-w-2xl mx-auto">
          {error && (
            <div className="bg-error/10 border border-error/20 text-error text-sm p-4 rounded-lg mb-6 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              {error}
            </div>
          )}

          {uploadError && (
            <div className="bg-error/10 border border-error/20 text-error text-sm p-4 rounded-lg mb-6 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              {uploadError}
            </div>
          )}

          {saved && (
            <div className="bg-green-50 border border-green-200 text-green-700 text-sm p-4 rounded-lg mb-6 flex items-center gap-2">
              <CheckCircle className="w-4 h-4 shrink-0" />
              Changes saved successfully!
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Images */}
            <div className="bg-white rounded-2xl border border-slate-100 p-6 md:p-8">
              <div className="flex items-center justify-between mb-5">
                <h2 className="text-lg font-bold text-text">Images</h2>
                {!isFeatured && (
                  <span className="text-xs text-text-secondary bg-slate-100 px-2 py-1 rounded-full">
                    <Star className="w-3 h-3 inline mr-1 text-amber-500" />
                    Upgrade to add photo gallery
                  </span>
                )}
              </div>

              <div className="space-y-6">
                {/* Logo & Cover row */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                  {/* Logo */}
                  <div>
                    <label className="label mb-2 block">Business Logo</label>
                    <div className="relative w-24 h-24 rounded-xl border-2 border-dashed border-slate-200 overflow-hidden bg-slate-50 flex items-center justify-center group hover:border-primary transition-colors">
                      {logoUrl ? (
                        <>
                          <img src={logoUrl} alt="Logo" className="w-full h-full object-contain" />
                          <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                            <label className="cursor-pointer text-white text-xs font-medium text-center p-2">
                              <ImagePlus className="w-5 h-5 mx-auto mb-1" />
                              Change
                              <input {...uploadInput('logo')} />
                            </label>
                          </div>
                        </>
                      ) : (
                        <label className="cursor-pointer flex flex-col items-center justify-center w-full h-full text-slate-400 hover:text-primary transition-colors">
                          <ImagePlus className="w-6 h-6 mb-1" />
                          <span className="text-xs">Upload</span>
                          <input {...uploadInput('logo')} />
                        </label>
                      )}
                      {uploading === 'logo' && (
                        <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                          <Loader2 className="w-5 h-5 text-white animate-spin" />
                        </div>
                      )}
                    </div>
                    <p className="text-xs text-text-secondary mt-1.5">JPG, PNG, WebP or GIF · max 10MB</p>
                  </div>

                  {/* Cover Image */}
                  <div>
                    <label className="label mb-2 block">Cover Image</label>
                    <div className="relative rounded-xl border-2 border-dashed border-slate-200 overflow-hidden bg-slate-50 flex items-center justify-center group hover:border-primary transition-colors aspect-[16/9]">
                      {coverUrl ? (
                        <>
                          <img src={coverUrl} alt="Cover" className="w-full h-full object-cover" />
                          <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                            <label className="cursor-pointer text-white text-xs font-medium text-center p-2">
                              <ImagePlus className="w-5 h-5 mx-auto mb-1" />
                              Change
                              <input {...uploadInput('cover')} />
                            </label>
                          </div>
                        </>
                      ) : (
                        <label className="cursor-pointer flex flex-col items-center justify-center text-slate-400 hover:text-primary transition-colors">
                          <ImagePlus className="w-6 h-6 mb-1" />
                          <span className="text-xs">Upload cover</span>
                          <input {...uploadInput('cover')} />
                        </label>
                      )}
                      {uploading === 'cover' && (
                        <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                          <Loader2 className="w-5 h-5 text-white animate-spin" />
                        </div>
                      )}
                    </div>
                    <p className="text-xs text-text-secondary mt-1.5">Displayed at the top of your listing · max 10MB</p>
                  </div>
                </div>

                {/* Photo Gallery — Featured and above */}
                {isFeatured ? (
                  <div>
                    <div className="flex items-center justify-between mb-3">
                      <label className="label mb-0">Photo Gallery</label>
                      <span className="text-xs text-text-secondary">{photos.length} / 10</span>
                    </div>

                    {photos.length > 0 && (
                      <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-3 mb-3">
                        {photos.map((url, i) => (
                          <div key={i} className="relative aspect-square rounded-lg border border-slate-200 overflow-hidden group">
                            <img src={url} alt={`Photo ${i + 1}`} className="w-full h-full object-cover" />
                            <button
                              type="button"
                              onClick={() => handleDeletePhoto(url)}
                              className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/60 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity hover:bg-red-500"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    {photos.length < 10 && (
                      <label className="flex items-center justify-center gap-2 w-full py-4 rounded-xl border-2 border-dashed border-slate-200 text-slate-400 hover:border-primary hover:text-primary cursor-pointer transition-colors">
                        <ImagePlus className="w-5 h-5" />
                        <span className="text-sm font-medium">Add photo</span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp,image/gif"
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0]
                            if (file) handleImageUpload(file, 'photo')
                            e.target.value = ''
                          }}
                        />
                        {uploading === 'photo' && <Loader2 className="w-4 h-4 animate-spin" />}
                      </label>
                    )}
                    <p className="text-xs text-text-secondary mt-1.5">Up to 10 photos · max 10MB each · JPG, PNG, WebP or GIF</p>
                  </div>
                ) : (
                  <div className="text-center py-4 text-sm text-text-secondary bg-slate-50 rounded-xl">
                    <Star className="w-4 h-4 inline mr-1 text-amber-500" />
                    Photo gallery is available for{' '}
                    <Link href="/pricing" className="text-primary font-medium hover:underline">Featured</Link> listings and above
                    {' '}— up to 10 photos to showcase your business.
                  </div>
                )}
              </div>
            </div>

            {/* Basic Info */}
            <div className="bg-white rounded-2xl border border-slate-100 p-6 md:p-8">
              <h2 className="text-lg font-bold text-text mb-5">Basic Information</h2>
              <div className="space-y-4">
                <div>
                  <label className="label">Business Name</label>
                  <input value={form.name} onChange={e => update('name', e.target.value)} className={`input ${errClass('name')}`} required />
                  {fieldError('name') && <p className="text-xs text-red-500 mt-1">{fieldError('name')}</p>}
                </div>
                <div>
                  <label className="label">Tagline <span className="text-text-secondary font-normal">(optional)</span></label>
                  <input value={form.tagline} onChange={e => update('tagline', e.target.value)} className={`input ${errClass('tagline')}`} placeholder="Your trusted business tagline" />
                  {fieldError('tagline') && <p className="text-xs text-red-500 mt-1">{fieldError('tagline')}</p>}
                </div>
                <div>
                  <label className="label">Category</label>
                  <select value={form.categoryId} onChange={e => update('categoryId', e.target.value)} className={`input ${errClass('categoryId')}`}>
                    {categories.map(cat => (
                      <option key={cat.id} value={cat.id}>{cat.name}</option>
                    ))}
                  </select>
                  {fieldError('categoryId') && <p className="text-xs text-red-500 mt-1">{fieldError('categoryId')}</p>}
                </div>
              </div>
            </div>

            {/* Location */}
            <div className="bg-white rounded-2xl border border-slate-100 p-6 md:p-8">
              <h2 className="text-lg font-bold text-text mb-5">Location</h2>
              <div className="space-y-4">
                <div>
                  <label className="label">Street Address</label>
                  <input value={form.address} onChange={e => update('address', e.target.value)} className={`input ${errClass('address')}`} />
                  {fieldError('address') && <p className="text-xs text-red-500 mt-1">{fieldError('address')}</p>}
                </div>
                <div className="grid grid-cols-3 gap-4">
                  <div className="col-span-2">
                    <label className="label">City</label>
                    <input value={form.city} onChange={e => update('city', e.target.value)} className={`input ${errClass('city')}`} />
                    {fieldError('city') && <p className="text-xs text-red-500 mt-1">{fieldError('city')}</p>}
                  </div>
                  <div>
                    <label className="label">State</label>
                    <input value={form.state} onChange={e => update('state', e.target.value.toUpperCase())} className={`input ${errClass('state')}`} maxLength={2} placeholder="CA" />
                    {fieldError('state') && (
                      <p className="text-xs text-red-500 mt-1">{fieldError('state')}</p>
                    )}
                  </div>
                </div>
                <div>
                  <label className="label">ZIP Code</label>
                  <input
                    value={form.zip}
                    onChange={e => update('zip', e.target.value)}
                    className={`input ${errClass('zip')}`}
                    placeholder="92553"
                  />
                  {fieldError('zip') && (
                    <p className="text-xs text-red-500 mt-1">{fieldError('zip')}</p>
                  )}
                </div>
              </div>
            </div>

            {/* Contact */}
            <div className="bg-white rounded-2xl border border-slate-100 p-6 md:p-8">
              <h2 className="text-lg font-bold text-text mb-5">Contact Information</h2>
              <div className="space-y-4">
                <div>
                  <label className="label">Phone</label>
                  <input type="tel" value={form.phone} onChange={e => update('phone', e.target.value)} className={`input ${errClass('phone')}`} placeholder="(951) 555-0100" />
                  {fieldError('phone') && <p className="text-xs text-red-500 mt-1">{fieldError('phone')}</p>}
                </div>
                <div>
                  <label className="label">Email</label>
                  <input type="email" value={form.email} onChange={e => update('email', e.target.value)} className={`input ${errClass('email')}`} />
                  {fieldError('email') && <p className="text-xs text-red-500 mt-1">{fieldError('email')}</p>}
                </div>
                <div>
                  <label className="label">Website</label>
                  <input value={form.website} onChange={e => update('website', e.target.value)} className={`input ${errClass('website')}`} placeholder="https://..." />
                  {fieldError('website') && <p className="text-xs text-red-500 mt-1">{fieldError('website')}</p>}
                </div>
                <div>
                  <label className="label">Google Business Place ID <span className="text-text-secondary font-normal">(optional)</span></label>
                  <input value={form.googleBusiness} onChange={e => update('googleBusiness', e.target.value)} className={`input font-mono text-xs ${errClass('googleBusiness')}`} placeholder="ChIJ..." />
                  <p className="text-xs text-text-secondary mt-1">Paste from Google Places or your Business Profile URL</p>
                  {fieldError('googleBusiness') && <p className="text-xs text-red-500 mt-1">{fieldError('googleBusiness')}</p>}
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="label">Google Rating <span className="text-text-secondary font-normal">(0–5)</span></label>
                    <input type="number" step="0.1" min="0" max="5" value={form.googleRating} onChange={e => update('googleRating', e.target.value)} className={`input ${errClass('googleRating')}`} placeholder="4.5" />
                    {fieldError('googleRating') && <p className="text-xs text-red-500 mt-1">{fieldError('googleRating')}</p>}
                  </div>
                  <div>
                    <label className="label">Google Review Count</label>
                    <input type="number" min="0" value={form.googleReviewCount} onChange={e => update('googleReviewCount', e.target.value)} className={`input ${errClass('googleReviewCount')}`} placeholder="128" />
                    {fieldError('googleReviewCount') && <p className="text-xs text-red-500 mt-1">{fieldError('googleReviewCount')}</p>}
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="label">Facebook URL</label>
                    <input value={form.facebook} onChange={e => update('facebook', e.target.value)} className={`input ${errClass('facebook')}`} placeholder="https://facebook.com/..." />
                    {fieldError('facebook') && <p className="text-xs text-red-500 mt-1">{fieldError('facebook')}</p>}
                  </div>
                  <div>
                    <label className="label">Instagram URL</label>
                    <input value={form.instagram} onChange={e => update('instagram', e.target.value)} className={`input ${errClass('instagram')}`} placeholder="https://instagram.com/..." />
                    {fieldError('instagram') && <p className="text-xs text-red-500 mt-1">{fieldError('instagram')}</p>}
                  </div>
                </div>
              </div>
            </div>

            {/* Description */}
            <div className="bg-white rounded-2xl border border-slate-100 p-6 md:p-8">
              <h2 className="text-lg font-bold text-text mb-5">Description</h2>
              <div>
                <label className="label">
                  Business Description
                  <span className="text-text-secondary font-normal ml-2">({form.description.length} / 2000 chars · min 50)</span>
                </label>
                <textarea
                  value={form.description}
                  onChange={e => update('description', e.target.value)}
                  className={`input min-h-[180px] resize-none ${errClass('description')}`}
                  maxLength={2000}
                />
                {fieldError('description') && <p className="text-xs text-red-500 mt-1">{fieldError('description')}</p>}
              </div>
            </div>

            {/* Hours */}
            <div className="bg-white rounded-2xl border border-slate-100 p-6 md:p-8">
              <h2 className="text-lg font-bold text-text mb-5">Hours of Operation</h2>
              <div className="space-y-3">
                {Object.entries(dayLabels).map(([key, label]) => (
                  <div key={key} className="flex items-center gap-3 text-sm">
                    <span className="w-28 text-text-secondary shrink-0">{label}</span>
                    <label className="flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={!hours[key].closed}
                        onChange={e => updateHours(key, 'closed', !e.target.checked)}
                        className="rounded"
                      />
                      <span className="text-xs text-text-secondary">Open</span>
                    </label>
                    {!hours[key].closed && (
                      <>
                        <input
                          type="text"
                          value={hours[key].open}
                          onChange={e => updateHours(key, 'open', e.target.value)}
                          className="input w-28 text-sm py-1.5"
                          placeholder="9:00 AM"
                        />
                        <span className="text-text-secondary">–</span>
                        <input
                          type="text"
                          value={hours[key].close}
                          onChange={e => updateHours(key, 'close', e.target.value)}
                          className="input w-28 text-sm py-1.5"
                          placeholder="5:00 PM"
                        />
                      </>
                    )}
                    {hours[key].closed && (
                      <span className="text-xs text-slate-400 italic">Closed</span>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Languages & Badges */}
            <div className="bg-white rounded-2xl border border-slate-100 p-6 md:p-8">
              <h2 className="text-lg font-bold text-text mb-1">Languages &amp; Badges</h2>
              <p className="text-sm text-text-secondary mb-5">
                Helps customers find your business when they search.
              </p>
              <label className="flex items-start gap-3 cursor-pointer p-3 rounded-xl border border-slate-100 hover:border-primary/40 transition-colors">
                <input
                  type="checkbox"
                  checked={form.seHablaEspanol}
                  onChange={e => update('seHablaEspanol', e.target.checked)}
                  className="mt-0.5 rounded border-slate-300 text-primary focus:ring-primary"
                />
                <span>
                  <span className="block text-sm font-semibold text-text">
                    Se Habla Español
                  </span>
                  <span className="block text-xs text-text-secondary leading-relaxed mt-0.5">
                    Display a “Se Habla Español” badge on your listing card so
                    Spanish-speaking customers know you serve them in Spanish.
                  </span>
                </span>
              </label>

              {/* Chamber affiliations — admin-only. Shown when the page is
                  loaded for an admin (isAdmin=true). Owners editing their own
                  listing never see this section; if you want owners to be
                  able to self-claim these, flip the isAdmin prop in
                  /dashboard/edit/page.tsx. */}
              {isAdmin && (
                <>
                  <div className="mt-5 pt-5 border-t border-slate-100">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-xs font-bold uppercase tracking-wider text-primary bg-primary/10 px-2 py-0.5 rounded">
                        Admin only
                      </span>
                      <span className="text-xs text-text-secondary">
                        Toggle chamber affiliations for this business.
                      </span>
                    </div>
                  </div>

                  <label className="mt-4 flex items-start gap-3 cursor-pointer p-3 rounded-xl border border-slate-100 hover:border-primary/40 transition-colors">
                    <input
                      type="checkbox"
                      checked={form.chamberMember}
                      onChange={e => update('chamberMember', e.target.checked)}
                      className="mt-0.5 rounded border-slate-300 text-primary focus:ring-primary"
                    />
                    <span>
                      <span className="block text-sm font-semibold text-text">
                        Moreno Valley Chamber of Commerce member
                      </span>
                      <span className="block text-xs text-text-secondary leading-relaxed mt-0.5">
                        Display the blue “Chamber Member” badge on this
                        listing. Toggle off to remove.
                      </span>
                    </span>
                  </label>

                  <label className="mt-2 flex items-start gap-3 cursor-pointer p-3 rounded-xl border border-slate-100 hover:border-primary/40 transition-colors">
                    <input
                      type="checkbox"
                      checked={form.hispanicChamberMember}
                      onChange={e => update('hispanicChamberMember', e.target.checked)}
                      className="mt-0.5 rounded border-slate-300 text-primary focus:ring-primary"
                    />
                    <span>
                      <span className="block text-sm font-semibold text-text">
                        Moreno Valley Hispanic Chamber of Commerce member
                      </span>
                      <span className="block text-xs text-text-secondary leading-relaxed mt-0.5">
                        Display the teal “Hispanic Chamber Member” badge on
                        this listing. Toggle off to remove.
                      </span>
                    </span>
                  </label>
                </>
              )}
            </div>

            {/* Deal */}
            <div className="bg-white rounded-2xl border border-slate-100 p-6 md:p-8">
              <h2 className="text-lg font-bold text-text mb-5">Special Offer</h2>
              <div className="flex items-center gap-3 mb-4">
                <button
                  type="button"
                  onClick={() => update('hasCoupon', !form.hasCoupon)}
                  className={`relative w-12 h-6 rounded-full transition-colors ${form.hasCoupon ? 'bg-primary' : 'bg-slate-200'}`}
                >
                  <span className={`absolute top-1 w-4 h-4 rounded-full bg-white shadow transition-transform ${form.hasCoupon ? 'translate-x-7' : 'translate-x-1'}`} />
                </button>
                <span className="text-sm font-medium text-text">{form.hasCoupon ? 'Deal is active' : 'No deal'}</span>
              </div>
              {form.hasCoupon && (
                <div className="space-y-4 bg-slate-50 rounded-xl p-5">
                  <div>
                    <label className="label">Deal Headline</label>
                    <input value={form.couponHeadline} onChange={e => update('couponHeadline', e.target.value)} className={`input ${errClass('coupon')}`} placeholder="e.g. 20% off first service" maxLength={80} />
                    {fieldError('coupon') && <p className="text-xs text-red-500 mt-1">{fieldError('coupon')}</p>}
                  </div>
                  <div>
                    <label className="label">Details</label>
                    <textarea value={form.couponDescription} onChange={e => update('couponDescription', e.target.value)} className="input min-h-[80px] resize-none" placeholder="Terms and conditions..." maxLength={300} />
                  </div>
                  {/* Deal image — uploaded to Vercel Blob, URL stored on coupon JSON */}
                  <div>
                    <label className="label">Deal Image <span className="text-text-secondary font-normal">(optional)</span></label>
                    {dealImageUrlMode ? (
                      <div className="space-y-2">
                        <input
                          value={form.couponImageUrl}
                          onChange={e => update('couponImageUrl', e.target.value)}
                          className="input"
                          placeholder="https://..."
                        />
                        <button type="button" onClick={() => setDealImageUrlMode(false)} className="inline-flex items-center gap-1.5 text-xs font-medium text-text-secondary hover:text-primary">
                          <ImagePlus className="w-3.5 h-3.5" /> Upload an image instead
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-start gap-3">
                        <div className="shrink-0">
                          {form.couponImageUrl ? (
                            <img src={form.couponImageUrl} alt="Deal preview" className="w-24 h-24 rounded-lg object-cover bg-slate-100" />
                          ) : (
                            <div className="w-24 h-24 rounded-lg bg-slate-100 flex items-center justify-center text-text-secondary text-xs">No image</div>
                          )}
                        </div>
                        <div className="flex-1 space-y-2">
                          {dealImageError && (
                            <div className="flex items-start gap-2 p-2 bg-red-50 border border-red-200 rounded-lg text-red-700 text-xs">
                              <AlertCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                              <span>{dealImageError}</span>
                            </div>
                          )}
                          <div className="flex flex-wrap items-center gap-2">
                            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary text-white text-xs font-semibold hover:bg-primary/90 cursor-pointer transition-colors">
                              {dealImageUploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ImagePlus className="w-3.5 h-3.5" />}
                              {dealImageUploading ? 'Uploading…' : form.couponImageUrl ? 'Replace image' : 'Upload image'}
                              <input
                                type="file"
                                accept="image/jpeg,image/png,image/webp,image/gif"
                                className="hidden"
                                onChange={(e) => {
                                  const file = e.target.files?.[0]
                                  if (file) handleDealImageUpload(file)
                                  e.target.value = ''
                                }}
                              />
                            </label>
                            {form.couponImageUrl && (
                              <button type="button" onClick={() => update('couponImageUrl', '')} className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-text text-xs font-medium hover:bg-slate-50 transition-colors">
                                <X className="w-3.5 h-3.5" /> Remove
                              </button>
                            )}
                          </div>
                          <button type="button" onClick={() => setDealImageUrlMode(true)} className="inline-flex items-center gap-1.5 text-xs font-medium text-text-secondary hover:text-primary">
                            <LinkIcon className="w-3.5 h-3.5" /> Or paste a URL
                          </button>
                          <p className="text-xs text-text-secondary">JPEG / PNG / WEBP / GIF. Max 10MB. Stored on Vercel Blob.</p>
                        </div>
                      </div>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="label">Promo Code <span className="text-text-secondary font-normal">(optional)</span></label>
                      <input value={form.couponCode} onChange={e => update('couponCode', e.target.value.toUpperCase())} className="input font-mono" placeholder="SAVE20" maxLength={20} />
                    </div>
                    <div>
                      <label className="label">Expires <span className="text-text-secondary font-normal">(optional)</span></label>
                      <input type="date" value={form.couponExpiresAt} onChange={e => update('couponExpiresAt', e.target.value)} className="input" />
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Submit */}
            <div className="flex items-center justify-end gap-3">
              <Link href="/dashboard" className="btn-outline">
                Cancel
              </Link>
              <button
                type="submit"
                disabled={saving}
                className="btn-primary flex items-center gap-2"
              >
                {saving ? <><Loader2 className="w-4 h-4 animate-spin" /> Saving...</> : <><CheckCircle className="w-4 h-4" /> Save Changes</>}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  )
}
