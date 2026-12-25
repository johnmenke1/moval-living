'use client'

import { useState } from 'react'
import { CreditCard, Loader2 } from 'lucide-react'

/**
 * Opens the Stripe billing portal (update card, switch plan, cancel) for a
 * business that has a Stripe customer. Calls POST /api/stripe/portal.
 */
export default function ManageBillingButton({ planLabel }: { planLabel: string }) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const open = async () => {
    setLoading(true)
    setError('')
    try {
      const res = await fetch('/api/stripe/portal', { method: 'POST' })
      const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string }
      if (!res.ok || !data.url) throw new Error(data.error || `Could not open billing (${res.status})`)
      window.location.href = data.url
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open billing. Please try again.')
      setLoading(false)
    }
  }

  return (
    <div className="bg-white rounded-xl border border-slate-100 p-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <p className="font-bold text-text">{planLabel} plan</p>
        <p className="text-sm text-text-secondary">Update your card, switch plans or cancel in the Stripe billing portal.</p>
        {error && <p className="mt-1 text-sm text-red-700">{error}</p>}
      </div>
      <button
        type="button"
        onClick={open}
        disabled={loading}
        className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-text hover:bg-slate-50 disabled:opacity-50"
      >
        {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <CreditCard className="h-4 w-4" aria-hidden />}
        Manage billing
      </button>
    </div>
  )
}
