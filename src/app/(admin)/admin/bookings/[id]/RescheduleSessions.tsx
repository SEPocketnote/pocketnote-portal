'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

const DAYS = [
  { value: 1, label: 'Monday' },
  { value: 2, label: 'Tuesday' },
  { value: 3, label: 'Wednesday' },
  { value: 4, label: 'Thursday' },
  { value: 5, label: 'Friday' },
  { value: 6, label: 'Saturday' },
  { value: 7, label: 'Sunday' },
]

export default function RescheduleSessions({
  bookingId,
  scheduledCount,
  defaultTime,
  defaultDuration,
}: {
  bookingId: string
  scheduledCount: number
  defaultTime: string
  defaultDuration: number
}) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [dayOfWeek, setDayOfWeek] = useState('')
  const [time, setTime] = useState(defaultTime)
  const [duration, setDuration] = useState(String(defaultDuration))
  const [notify, setNotify] = useState(true)
  const [confirming, setConfirming] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  function reset() {
    setOpen(false)
    setConfirming(false)
    setDayOfWeek('')
    setTime(defaultTime)
    setDuration(String(defaultDuration))
    setNotify(true)
    setError('')
  }

  function handlePreview() {
    if (!dayOfWeek || !time) {
      setError('Please select a day and time.')
      return
    }
    setError('')
    setConfirming(true)
  }

  async function handleConfirm() {
    setLoading(true)
    setError('')
    const res = await fetch(`/api/admin/bookings/${bookingId}/reschedule-sessions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        dayOfWeek: parseInt(dayOfWeek),
        time,
        durationMinutes: parseInt(duration),
        notify,
      }),
    })
    setLoading(false)
    if (!res.ok) {
      const json = await res.json().catch(() => ({}))
      setError(json.error ?? 'Failed to reschedule sessions.')
      setConfirming(false)
      return
    }
    reset()
    router.refresh()
  }

  if (!open) {
    return (
      <div className="flex justify-end mb-2">
        <button
          onClick={() => setOpen(true)}
          className="text-xs text-muted-foreground hover:text-primary"
        >
          Reschedule future
        </button>
      </div>
    )
  }

  const selectedDay = DAYS.find(d => d.value === parseInt(dayOfWeek))

  return (
    <div className="bg-muted/30 border border-border rounded-xl p-4 space-y-3 mb-3">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Reschedule future sessions
        </p>
        <button onClick={reset} className="text-xs text-muted-foreground hover:text-primary">
          Cancel
        </button>
      </div>

      {!confirming ? (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="text-xs text-muted-foreground block mb-1">New day</label>
              <select
                className="input text-sm"
                value={dayOfWeek}
                onChange={e => setDayOfWeek(e.target.value)}
              >
                <option value="">Select day…</option>
                {DAYS.map(d => <option key={d.value} value={d.value}>{d.label}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs text-muted-foreground block mb-1">New time (tutor&apos;s timezone)</label>
              <input
                type="time"
                className="input text-sm"
                value={time}
                onChange={e => setTime(e.target.value)}
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground block mb-1">Duration (min)</label>
              <input
                type="number"
                min="15"
                step="15"
                className="input text-sm"
                value={duration}
                onChange={e => setDuration(e.target.value)}
              />
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm cursor-pointer select-none">
            <input
              type="checkbox"
              checked={notify}
              onChange={e => setNotify(e.target.checked)}
              className="accent-primary"
            />
            Notify tutor and parent
          </label>
          {error && <p className="text-xs text-destructive">{error}</p>}
          <div className="flex gap-2">
            <button onClick={handlePreview} className="btn btn-primary text-xs px-3 py-1.5">
              Preview
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="text-sm">
            Move <span className="font-semibold">{scheduledCount} future session{scheduledCount !== 1 ? 's' : ''}</span> to{' '}
            <span className="font-semibold">{selectedDay?.label}s at {time}</span>
            {parseInt(duration) !== defaultDuration && (
              <>, duration changed to <span className="font-semibold">{duration} min</span></>
            )}
            .{' '}
            {notify ? 'Tutor and parent will be notified.' : 'No notifications will be sent.'}
          </p>
          {error && <p className="text-xs text-destructive">{error}</p>}
          <div className="flex gap-2">
            <button
              onClick={handleConfirm}
              disabled={loading}
              className="btn btn-primary text-xs px-3 py-1.5 disabled:opacity-50"
            >
              {loading ? 'Rescheduling…' : 'Confirm'}
            </button>
            <button
              onClick={() => setConfirming(false)}
              disabled={loading}
              className="btn text-xs px-3 py-1.5"
            >
              Back
            </button>
          </div>
        </>
      )}
    </div>
  )
}
