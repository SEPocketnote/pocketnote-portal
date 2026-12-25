'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { PLAN_LABELS, type PaymentPlan } from '@/lib/session-payment'
import InstalmentTicks from '@/components/admin/payments/InstalmentTicks'
import MarkPaid from '@/components/admin/payments/MarkPaid'

type PlanChoice = keyof typeof PLAN_LABELS

export default function PaymentPanel({ bookingId, plan, instalmentsTotal, instalmentsPaid, unpaidCount }: {
  bookingId: string
  plan: PaymentPlan
  instalmentsTotal: number | null
  instalmentsPaid: number
  unpaidCount: number
}) {
  const router = useRouter()
  const [editing, setEditing] = useState(false)
  const [choice, setChoice] = useState<PlanChoice>(plan ?? 'session')
  const [total, setTotal] = useState(String(instalmentsTotal ?? 2))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  function close() {
    setEditing(false)
    setChoice(plan ?? 'session')
    setTotal(String(instalmentsTotal ?? 2))
    setError('')
  }

  async function save() {
    const n = parseInt(total)
    if (choice === 'instalments' && !(n >= 2 && n <= 12)) { setError('Enter between 2 and 12 instalments.'); return }
    setSaving(true)
    setError('')
    const res = await fetch(`/api/admin/bookings/${bookingId}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        paymentPlan: choice,
        ...(choice === 'instalments' ? { instalmentsTotal: n, instalmentsPaid } : {}),
      }),
    }).catch(() => null)
    setSaving(false)
    if (!res?.ok) { setError('Not saved. Please try again.'); return }
    setEditing(false)
    router.refresh()
  }

  return (
    <section className="bg-white rounded-2xl shadow-card p-4 mt-4 space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Payment: {PLAN_LABELS[plan ?? 'session']}
        </h2>
        <button type="button" onClick={() => (editing ? close() : setEditing(true))} className="text-xs text-muted-foreground hover:text-primary">
          {editing ? 'Cancel' : 'Change'}
        </button>
      </div>

      {editing ? (
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label htmlFor="payment-plan" className="text-xs text-muted-foreground block mb-1">Pays by</label>
            <select id="payment-plan" className="input text-sm" value={choice} onChange={e => setChoice(e.target.value as PlanChoice)}>
              {(Object.keys(PLAN_LABELS) as PlanChoice[]).map(k => <option key={k} value={k}>{PLAN_LABELS[k]}</option>)}
            </select>
          </div>
          {choice === 'instalments' && (
            <div>
              <label htmlFor="instalments-total" className="text-xs text-muted-foreground block mb-1">Instalments</label>
              <input id="instalments-total" type="number" min={2} max={12} className="input w-24 text-sm" value={total} onChange={e => setTotal(e.target.value)} />
            </div>
          )}
          <button type="button" onClick={save} disabled={saving} className="btn btn-primary text-xs px-3 py-2 disabled:opacity-50">
            {saving ? 'Saving…' : 'Save'}
          </button>
        </div>
      ) : (
        <>
          {plan === 'instalments' && instalmentsTotal && (
            <InstalmentTicks bookingId={bookingId} total={instalmentsTotal} paid={instalmentsPaid} />
          )}
          {unpaidCount > 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm">{unpaidCount} unpaid session{unpaidCount !== 1 ? 's' : ''}</p>
              <MarkPaid bookingId={bookingId} unpaidCount={unpaidCount} allowAll={plan !== null} />
            </div>
          ) : plan !== 'instalments' && (
            <p className="text-sm text-muted-foreground">No unpaid sessions.</p>
          )}
        </>
      )}
      {error && <p className="text-xs text-destructive">{error}</p>}
    </section>
  )
}
