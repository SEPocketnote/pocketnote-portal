'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

// Instalments are ticked off in order: ticking the 2nd means the 1st is paid too
export default function InstalmentTicks({ bookingId, total, paid }: { bookingId: string; total: number; paid: number }) {
  const router = useRouter()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function setPaid(next: number) {
    setSaving(true)
    setError('')
    const res = await fetch(`/api/admin/bookings/${bookingId}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ instalmentsPaid: next }),
    }).catch(() => null)
    setSaving(false)
    if (!res?.ok) { setError('Not saved. Please try again.'); return }
    router.refresh()
  }

  return (
    <div>
      <p className="text-sm font-medium mb-2">{paid} of {total} instalments paid</p>
      <div className="flex flex-wrap gap-2">
        {Array.from({ length: total }, (_, i) => i + 1).map(n => (
          <label key={n} className={`flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer ${
            n <= paid ? 'border-green-200 bg-green-50 text-green-700' : 'border-border bg-white'
          }`}>
            <input type="checkbox" className="accent-primary" checked={n <= paid} disabled={saving}
              onChange={() => setPaid(n <= paid ? n - 1 : n)} />
            Instalment {n}
          </label>
        ))}
      </div>
      {error && <p className="text-xs text-destructive mt-2">{error}</p>}
    </div>
  )
}
