'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { X, FileText } from 'lucide-react'
import PaymentSelect from '@/components/admin/payments/PaymentSelect'
import type { PaymentPlan } from '@/lib/session-payment'
import { formatSessionDateFullYear, formatTime, toZonedDatetimeInput, toUtcFromZoned } from '@/lib/timezone'

const STATUS_STYLES: Record<string, string> = {
  scheduled: 'bg-blue-100 text-blue-700',
  completed: 'bg-green-100 text-green-700',
  cancelled: 'bg-red-100 text-red-700',
  rescheduled: 'bg-yellow-100 text-yellow-700',
}

type ProgressReport = {
  covered: string | null
  went_well: string | null
  needs_work: string | null
  next_session_plan: string | null
  notes: string | null
}

export default function SessionRow({ sessionId, index, scheduledAt, status, durationMinutes, timezone, paymentStatus, plan, report }: {
  sessionId: string
  index: number
  scheduledAt: string
  status: string
  durationMinutes: number
  timezone: string
  paymentStatus: string | null
  plan: PaymentPlan
  report?: ProgressReport | null
}) {
  const router = useRouter()
  const [editing, setEditing] = useState(false)
  const [notesOpen, setNotesOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const [cancelConfirm, setCancelConfirm] = useState(false)
  const [datetimeValue, setDatetimeValue] = useState(toZonedDatetimeInput(scheduledAt, timezone))
  const [statusValue, setStatusValue] = useState(status)
  const [durationValue, setDurationValue] = useState(String(durationMinutes ?? 60))

  async function confirmCancel() {
    setCancelling(true)
    await fetch(`/api/admin/sessions/${sessionId}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ status: 'cancelled' }),
    })
    setCancelConfirm(false)
    setCancelling(false)
    router.refresh()
  }

  async function save() {
    setLoading(true)
    await fetch(`/api/admin/sessions/${sessionId}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        scheduled_at: toUtcFromZoned(datetimeValue, timezone).toISOString(),
        status: statusValue,
        duration_minutes: parseInt(durationValue),
      }),
    })
    setEditing(false)
    router.refresh()
    setLoading(false)
  }

  function cancelEdit() {
    setDatetimeValue(toZonedDatetimeInput(scheduledAt, timezone))
    setStatusValue(status)
    setDurationValue(String(durationMinutes ?? 60))
    setEditing(false)
  }

  if (editing) {
    return (
      <div className="px-4 py-3 space-y-3">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span className="w-16">Session {index}</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="text-xs text-muted-foreground block mb-1">Date & time</label>
            <input
              type="datetime-local"
              className="input text-sm"
              value={datetimeValue}
              onChange={e => setDatetimeValue(e.target.value)}
            />
          </div>
          <div>
            <label className="text-xs text-muted-foreground block mb-1">Duration (min)</label>
            <input
              type="number"
              min="15"
              step="15"
              className="input text-sm"
              value={durationValue}
              onChange={e => setDurationValue(e.target.value)}
            />
          </div>
          <div>
            <label className="text-xs text-muted-foreground block mb-1">Status</label>
            <select
              className="input text-sm"
              value={statusValue}
              onChange={e => setStatusValue(e.target.value)}
            >
              <option value="scheduled">Scheduled</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
              <option value="rescheduled">Rescheduled</option>
            </select>
          </div>
        </div>
        <div className="flex gap-2">
          <button onClick={save} disabled={loading}
            className="btn btn-primary text-xs px-3 py-1.5 disabled:opacity-50">
            {loading ? 'Saving…' : 'Save'}
          </button>
          <button onClick={cancelEdit} disabled={loading}
            className="btn text-xs px-3 py-1.5">
            Cancel
          </button>
        </div>
      </div>
    )
  }

  return (
    <>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between px-4 py-3">
        <div className="flex items-center gap-4">
          <span className="text-xs text-muted-foreground w-16">Session {index}</span>
          <div>
            <p className="text-sm font-medium">{formatSessionDateFullYear(scheduledAt, timezone)}</p>
            <p className="text-xs text-muted-foreground">{formatTime(scheduledAt, timezone)} · {durationMinutes} min</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          {report && (
            <button
              onClick={() => setNotesOpen(o => !o)}
              title="View progress report"
              className={`transition-colors ${notesOpen ? 'text-primary' : 'text-muted-foreground hover:text-primary'}`}
            >
              <FileText className="w-3.5 h-3.5" />
            </button>
          )}
          <PaymentSelect
            sessionId={sessionId}
            scheduledAt={scheduledAt}
            status={status}
            paymentStatus={paymentStatus}
            plan={plan}
          />
          <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${STATUS_STYLES[status] ?? 'bg-muted text-muted-foreground'}`}>
            {status}
          </span>
          <button
            onClick={() => setEditing(true)}
            className="text-xs text-muted-foreground hover:text-primary"
          >
            Edit
          </button>
          {status === 'scheduled' && (
            cancelConfirm ? (
              <span className="flex items-center gap-2 text-xs">
                <span className="text-muted-foreground">Cancel session?</span>
                <button
                  onClick={confirmCancel}
                  disabled={cancelling}
                  className="text-destructive font-medium hover:underline disabled:opacity-50"
                >
                  {cancelling ? '…' : 'Yes'}
                </button>
                <button onClick={() => setCancelConfirm(false)} className="text-muted-foreground hover:underline">
                  No
                </button>
              </span>
            ) : (
              <button
                onClick={() => setCancelConfirm(true)}
                title="Cancel session"
                className="text-muted-foreground hover:text-destructive transition-colors"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )
          )}
        </div>
      </div>

      {/* Progress report notes */}
      {report && notesOpen && (
        <div className="px-4 pb-4 space-y-2 border-t border-border bg-muted/20">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground pt-3 mb-2">Progress report</p>
          {[
            ['Covered', report.covered],
            ['Went well', report.went_well],
            ['Needs work', report.needs_work],
            ['Next session plan', report.next_session_plan],
            ['Notes', report.notes],
          ].map(([label, value]) =>
            value ? (
              <div key={label as string}>
                <p className="text-xs text-muted-foreground">{label}</p>
                <p className="text-sm">{value}</p>
              </div>
            ) : null
          )}
        </div>
      )}
    </>
  )
}
