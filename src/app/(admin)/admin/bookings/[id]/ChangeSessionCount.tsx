'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

export default function ChangeSessionCount({ bookingId, futureCount, nextDate, nextTime, frequency }: {
  bookingId: string
  futureCount: number
  nextDate: string
  nextTime: string
  frequency: string
}) {
  const router = useRouter()
  const [mode, setMode] = useState<'add' | 'remove' | null>(null)
  const [count, setCount] = useState('1')
  const [startDate, setStartDate] = useState(nextDate)
  const [time, setTime] = useState(nextTime)
  const [paymentStatus, setPaymentStatus] = useState('pending')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  function open(next: 'add' | 'remove') {
    setMode(next)
    setCount('1')
    setStartDate(nextDate)
    setTime(nextTime)
    setPaymentStatus('pending')
    setError('')
  }

  const n = parseInt(count)
  const max = mode === 'remove' ? futureCount : 60

  async function save() {
    if (!(n >= 1 && n <= max)) { setError(`Enter a number from 1 to ${max}.`); return }
    if (mode === 'add' && (!startDate || !time)) { setError('Enter a date and time.'); return }
    setSaving(true)
    setError('')
    const res = await fetch(`/api/admin/bookings/${bookingId}/sessions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(mode === 'add'
        ? { action: 'add', count: n, startDate, time, paymentStatus }
        : { action: 'remove', count: n }),
    }).catch(() => null)
    setSaving(false)
    if (!res?.ok) {
      const json = await res?.json().catch(() => null)
      setError(json?.error ?? 'Not saved. Please try again.')
      return
    }
    setMode(null)
    router.refresh()
  }

  if (!mode) {
    return (
      <div className="flex justify-end gap-4 mb-2 text-xs">
        <button type="button" onClick={() => open('add')} className="text-primary font-medium hover:underline">Add sessions</button>
        {futureCount > 0 && (
          <button type="button" onClick={() => open('remove')} className="text-muted-foreground hover:text-primary">Remove sessions</button>
        )}
      </div>
    )
  }

  return (
    <div className="bg-muted/30 border border-border rounded-xl p-4 space-y-3 mb-3">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {mode === 'add' ? 'Add sessions' : 'Remove sessions'}
        </p>
        <button type="button" onClick={() => setMode(null)} className="text-xs text-muted-foreground hover:text-primary">Cancel</button>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div>
          <label htmlFor="count" className="text-xs text-muted-foreground block mb-1">How many</label>
          <input id="count" type="number" min={1} max={max} className="input text-sm" value={count} onChange={e => setCount(e.target.value)} />
        </div>
        {mode === 'add' && (
          <>
            <div>
              <label htmlFor="add-date" className="text-xs text-muted-foreground block mb-1">Starting</label>
              <input id="add-date" type="date" className="input text-sm" value={startDate} onChange={e => setStartDate(e.target.value)} />
            </div>
            <div>
              <label htmlFor="add-time" className="text-xs text-muted-foreground block mb-1">Time</label>
              <input id="add-time" type="time" className="input text-sm" value={time} onChange={e => setTime(e.target.value)} />
            </div>
            <div>
              <label htmlFor="add-payment" className="text-xs text-muted-foreground block mb-1">Payment</label>
              <select id="add-payment" className="input text-sm" value={paymentStatus} onChange={e => setPaymentStatus(e.target.value)}>
                <option value="pending">Unpaid</option>
                <option value="paid">Paid</option>
                <option value="waived">Free</option>
              </select>
            </div>
          </>
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        {mode === 'add'
          ? `More than one is added ${frequency}. Nobody is emailed.`
          : 'Cancels the last sessions in the enrolment. Nobody is emailed.'}
      </p>
      {error && <p className="text-xs text-destructive">{error}</p>}
      <button type="button" onClick={save} disabled={saving} className="btn btn-primary text-xs px-3 py-1.5 disabled:opacity-50">
        {saving ? 'Saving…' : mode === 'add' ? 'Add' : `Remove last ${n >= 1 ? n : ''}`}
      </button>
    </div>
  )
}
