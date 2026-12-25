'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { paymentState, type PaymentPlan, type PaymentState } from '@/lib/session-payment'

const STYLES: Record<PaymentState, string> = {
  paid: 'bg-green-100 text-green-700',
  free: 'bg-purple-100 text-purple-700',
  unpaid: 'bg-amber-100 text-amber-800',
  instalments: 'bg-muted text-muted-foreground',
  untracked: 'bg-muted text-muted-foreground',
  not_owing: 'bg-muted text-muted-foreground',
}

// What to call a session that isn't Paid, Free or Unpaid
const BLANK_LABELS: Partial<Record<PaymentState, string>> = {
  instalments: 'Instalments',
  untracked: 'Not tracked',
  not_owing: 'Not owing',
}

export default function PaymentSelect({ sessionId, scheduledAt, status, paymentStatus, plan }: {
  sessionId: string
  scheduledAt: string
  status: string
  paymentStatus: string | null
  plan: PaymentPlan
}) {
  const router = useRouter()
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)

  const session = { scheduled_at: scheduledAt, status, payment_status: paymentStatus }
  const state = paymentState(session, plan)
  // What this session goes back to if its mark is cleared
  const cleared = paymentState({ ...session, payment_status: null }, plan)
  const blankLabel = BLANK_LABELS[cleared]
  const value = state === 'paid' ? 'paid' : state === 'free' ? 'waived' : state === 'unpaid' ? 'pending' : ''

  async function change(next: string) {
    setSaving(true)
    setFailed(false)
    const res = await fetch(`/api/admin/sessions/${sessionId}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ payment_status: next || null }),
    }).catch(() => null)
    setSaving(false)
    if (!res?.ok) { setFailed(true); return }
    router.refresh()
  }

  return (
    <span className="inline-flex items-center gap-2">
      {failed && <span className="text-xs text-destructive">Not saved</span>}
      <select
        aria-label="Payment"
        value={value}
        disabled={saving}
        onChange={e => change(e.target.value)}
        className={`rounded-full border-0 py-0.5 pl-2 pr-1 text-xs font-medium cursor-pointer disabled:opacity-50 ${STYLES[state]}`}
      >
        {blankLabel && <option value="">{blankLabel}</option>}
        {status !== 'cancelled' && <option value="pending">Unpaid</option>}
        <option value="paid">Paid</option>
        <option value="waived">Free</option>
      </select>
    </span>
  )
}
