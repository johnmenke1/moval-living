'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { ImagePlus, X, CheckCircle2, Sparkles } from 'lucide-react'

const inputCls =
  'w-full rounded-xl bg-white border border-[#e6ddc8] px-3 py-2.5 text-sm text-[#14342a] placeholder:text-[#9aaea3] focus:outline-none focus:ring-2 focus:ring-[#d0342c]/35'

type Result = { id: string; pinned: boolean } | null

export function ChristmasEnterForm({ categories, maxPhotos }: { categories: string[]; maxPhotos: number }) {
  const [files, setFiles] = useState<File[]>([])
  const [showExact, setShowExact] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [duplicate, setDuplicate] = useState(false)
  const [result, setResult] = useState<Result>(null)

  const previews = useMemo(() => files.map((f) => URL.createObjectURL(f)), [files])
  useEffect(() => () => previews.forEach((u) => URL.revokeObjectURL(u)), [previews])

  function addFiles(list: FileList | null) {
    if (!list) return
    const next = [...files, ...Array.from(list)].slice(0, maxPhotos)
    setFiles(next)
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError(null)
    setDuplicate(false)
    const fd = new FormData(e.currentTarget)
    fd.delete('photos')
    files.forEach((f) => fd.append('photos', f))
    fd.set('showExactAddress', String(showExact))
    setSubmitting(true)
    try {
      const res = await fetch('/api/christmas/entries', { method: 'POST', body: fd })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        if (data.code === 'duplicate') setDuplicate(true)
        throw new Error(data.error ?? 'Something went wrong. Please try again.')
      }
      setResult({ id: data.id, pinned: !!data.pinned })
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.')
    } finally {
      setSubmitting(false)
    }
  }

  if (result) {
    return (
      <div className="mt-8 rounded-2xl border border-[#efd79b] bg-[#fff8e6] p-8 text-center">
        <CheckCircle2 className="w-12 h-12 text-[#b3202a] mx-auto" />
        <h2 className="font-christmas text-4xl text-[#14342a] mt-3">You&apos;re on the map! 🎄</h2>
        <p className="mt-2 text-[#3a5748]">
          Your house is live right now - no waiting, no approval. Neighbors can already find you and vote for your display.
        </p>
        {!result.pinned && (
          <p className="mt-3 rounded-xl border border-[#e8cd8b] bg-[#fff8e6] px-4 py-3 text-sm text-[#7a5c1c]">
            We couldn&apos;t place your pin automatically. Your house is listed and we&apos;ll nudge it into place on the map shortly.
          </p>
        )}
        <div className="mt-5 flex flex-wrap justify-center gap-3">
          <Link href={`/christmas?home=${result.id}`} className="rounded-xl bg-[#d0342c] hover:bg-[#e04a41] text-white font-bold px-6 py-3">
            See it on the map
          </Link>
          <button
            type="button"
            onClick={() => { setResult(null); setFiles([]); setError(null) }}
            className="rounded-xl border border-[#e6ddc8] hover:bg-[#f2f8f4] px-6 py-3 font-semibold"
          >
            Add another house
          </button>
        </div>
      </div>
    )
  }

  return (
    <form onSubmit={onSubmit} className="mt-8 space-y-6">
      {/* Honeypot */}
      <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />

      <p className="flex items-start gap-2 rounded-xl border border-[#e6ddc8] bg-white px-4 py-3 text-sm text-[#3a5748]">
        <Sparkles className="w-4 h-4 mt-0.5 shrink-0 text-[#b3202a]" />
        <span>
          Fill in as much or as little as you like - only the street address is required. Your entry appears on the map
          the moment you hit submit.
        </span>
      </p>

      <fieldset className="space-y-4">
        <legend className="font-christmas text-3xl text-[#14342a] mb-1">Your display</legend>
        <div>
          <label className="block text-sm text-[#2c4a3e] mb-1" htmlFor="displayName">Display name</label>
          <input id="displayName" name="displayName" maxLength={80} placeholder="e.g. The Garcia Winter Wonderland (optional)" className={inputCls} />
        </div>
        <div>
          <label className="block text-sm text-[#2c4a3e] mb-1" htmlFor="tagline">Tagline</label>
          <input id="tagline" name="tagline" maxLength={120} placeholder="One merry line (optional)" className={inputCls} />
        </div>
        <div>
          <label className="block text-sm text-[#2c4a3e] mb-1" htmlFor="description">Tell us about it</label>
          <textarea id="description" name="description" maxLength={800} rows={4}
            placeholder="Lights, inflatables, a theme, a story… (optional)" className={inputCls} />
        </div>
        {categories.length > 0 && (
          <div>
            <label className="block text-sm text-[#2c4a3e] mb-1" htmlFor="category">Category</label>
            <select id="category" name="category" className={inputCls} defaultValue="">
              <option value="">No preference</option>
              {categories.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
        )}
        <div>
          <span className="block text-sm text-[#2c4a3e] mb-1">Photos (up to {maxPhotos}, JPG/PNG/WebP, 10 MB each — optional)</span>
          <div className="flex flex-wrap gap-3">
            {previews.map((src, i) => (
              <div key={src} className="relative">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={src} alt={`Photo ${i + 1}`} className="h-28 w-28 rounded-xl object-cover border border-[#e6ddc8]" />
                <button type="button" aria-label="Remove photo" onClick={() => setFiles(files.filter((_, j) => j !== i))}
                  className="absolute -top-2 -right-2 rounded-full bg-[#14342a] p-1"><X className="w-4 h-4" /></button>
              </div>
            ))}
            {files.length < maxPhotos && (
              <label className="flex h-28 w-28 cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-[#cbd9cd] text-[#2c4a3e] hover:bg-[#f2f8f4]">
                <ImagePlus className="w-6 h-6" />
                <span className="text-xs mt-1">Add photo</span>
                <input type="file" accept="image/jpeg,image/png,image/webp" multiple className="hidden"
                  onChange={(e) => { addFiles(e.target.files); e.target.value = '' }} />
              </label>
            )}
          </div>
        </div>
      </fieldset>

      <fieldset className="space-y-4">
        <legend className="font-christmas text-3xl text-[#14342a] mb-1">Where is it?</legend>
        <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
          <div>
            <label className="block text-sm text-[#2c4a3e] mb-1" htmlFor="streetAddress">Street address *</label>
            <input id="streetAddress" name="streetAddress" required minLength={5} maxLength={160} autoComplete="street-address" placeholder="1234 Main St" className={inputCls} />
          </div>
          <div>
            <label className="block text-sm text-[#2c4a3e] mb-1" htmlFor="zip">ZIP</label>
            <input id="zip" name="zip" inputMode="numeric" pattern="\d{5}" maxLength={5} autoComplete="postal-code" placeholder="92553" className={inputCls} />
          </div>
        </div>
        <div className="rounded-xl border border-[#e6ddc8] bg-white p-4 space-y-3 text-sm">
          <p className="text-[#2c4a3e]">How should your home appear on the public map?</p>
          <label className="flex gap-3 cursor-pointer">
            <input type="radio" name="privacy" checked={!showExact} onChange={() => setShowExact(false)} className="mt-1 accent-[#d0342c]" />
            <span><span className="font-semibold text-[#14342a]">Near my street</span> <span className="text-[#5d7a6e]">(recommended)</span><br />
              <span className="text-[#5d7a6e]">Shows an approximate pin and your street name only.</span></span>
          </label>
          <label className="flex gap-3 cursor-pointer">
            <input type="radio" name="privacy" checked={showExact} onChange={() => setShowExact(true)} className="mt-1 accent-[#d0342c]" />
            <span><span className="font-semibold text-[#14342a]">Exact address</span><br />
              <span className="text-[#5d7a6e]">Shows the exact pin and full address so visitors can find your display.</span></span>
          </label>
        </div>
      </fieldset>

      <fieldset className="space-y-4">
        <legend className="font-christmas text-3xl text-[#14342a] mb-1">Phone <span className="text-sm font-normal text-[#5d7a6e]">(optional)</span></legend>
        <p className="text-sm text-[#4a6a5c] -mt-1">
          Entries are anonymous by default. A phone number is never shown publicly - it just lets us reach you about a prize.
        </p>
        <input id="contactPhone" name="contactPhone" type="tel" maxLength={40} autoComplete="tel" aria-label="Phone" className={inputCls} />
      </fieldset>

      {error && (
        <div role="alert" className="rounded-xl bg-[#fdeceb] border border-[#f3bcb8] px-4 py-3 text-sm text-[#8f2320]">
          {error}
          {duplicate && (
            <Link href="/christmas#map" className="mt-1 block font-semibold underline">
              See the houses already on the map →
            </Link>
          )}
        </div>
      )}

      <button type="submit" disabled={submitting}
        className="w-full rounded-xl bg-[#d0342c] hover:bg-[#e04a41] disabled:opacity-60 text-white font-bold py-3.5 text-lg transition shadow-[0_8px_20px_rgba(208,52,44,0.28)]">
        {submitting ? 'Adding your house…' : 'Put my house on the map 🎄'}
      </button>
      <p className="text-center text-xs text-[#6c8779]">
        No account, no approval, no waiting. One entry per address.
      </p>
    </form>
  )
}
