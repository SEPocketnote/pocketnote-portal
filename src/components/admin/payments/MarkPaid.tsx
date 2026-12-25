'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

// Marks several unpaid sessions as paid at once, earliest first
export default function MarkPaid({ bookingId, unpaidCount, allowAll }: {
  bookingId: string
  unpaidCount: number
  allowAll: boolean
}) {
  const router = useRouter()
  const [count, setCount] = useState('1')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  if (unpaidCount === 0) return null

  async function mark(n?: number) {
    setLoading(true)
    setError('')
    const res = await fetch(`/api/admin/bookings/${bookingId}/mark-paid`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(n ? { count: n } : {}),
    }).catch(() => null)
    setLoading(false)
    if (!res?.ok) { setError('Not saved. Please try again.'); return }
    router.refresh()
  }

  const n = parseInt(count)
  const valid = n >= 1 && n <= unpaidCount

  return (
    <div className="flex flex-wrap items-center gap-2 text-xs">
      {unpaidCount > 1 && (
        <>
          <label className="flex items-center gap-2">
            <span className="text-muted-foreground">Mark next</span>
            <input type="number" min={1} max={unpaidCount} value={count} onChange={e => setCount(e.target.value)}
              className="input w-16 text-xs py-1" />
          </label>
          <button type="button" onClick={() => mark(n)} disabled={loading || !valid} className="btn text-xs px-3 py-1.5 disabled:opacity-50">
            Paid
          </button>
        </>
      )}
      {(allowAll || unpaidCount === 1) && (
        <button type="button" onClick={() => mark()} disabled={loading} className="btn btn-primary text-xs px-3 py-1.5 disabled:opacity-50">
          {unpaidCount === 1 ? 'Mark paid' : `Mark all ${unpaidCount} paid`}
        </button>
      )}
      {error && <span className="text-destructive">{error}</span>}
    </div>
  )
}
