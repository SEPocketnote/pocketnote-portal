import Link from 'next/link'
import { createAdminClient } from '@/lib/supabase/admin'
import { isOwing, PAYMENT_TRACKING_START, PLAN_LABELS, type PaymentPlan } from '@/lib/session-payment'
import { formatSessionDateShort, stateToTimezone } from '@/lib/timezone'
import PaymentSelect from '@/components/admin/payments/PaymentSelect'
import MarkPaid from '@/components/admin/payments/MarkPaid'
import InstalmentTicks from '@/components/admin/payments/InstalmentTicks'

const PAGE = 1000 // the most rows the database returns at once
const BOOKING_FIELDS = 'id, status, payment_plan, instalments_total, instalments_paid, parents ( id, name ), students ( name ), tutors ( state )'

type Entry = { booking: any; sessions: any[] }

async function loadOwing(): Promise<Entry[]> {
  const admin = createAdminClient()
  const now = new Date()
  const start = new Date(PAYMENT_TRACKING_START).toISOString()
  const entries = new Map<string, Entry>()

  const { data: onInstalments, error: bookingsError } = await admin
    .from('bookings').select(BOOKING_FIELDS).eq('payment_plan', 'instalments').neq('status', 'cancelled')
  if (bookingsError) throw new Error(bookingsError.message)
  for (const b of onInstalments as any[]) {
    if (b.instalments_paid < b.instalments_total) entries.set(b.id, { booking: b, sessions: [] })
  }

  for (let from = 0; ; from += PAGE) {
    const { data, error } = await admin
      .from('sessions')
      .select(`id, scheduled_at, status, payment_status, bookings!inner ( ${BOOKING_FIELDS} )`)
      .neq('status', 'cancelled')
      .or(`payment_status.in.(pending,failed),and(payment_status.is.null,scheduled_at.gte."${start}",scheduled_at.lte."${now.toISOString()}")`)
      .order('scheduled_at').order('id')
      .range(from, from + PAGE - 1)
    if (error) throw new Error(error.message)
    for (const s of data as any[]) {
      const b = s.bookings
      // A cancelled enrolment only owes for sessions that were taught
      if (b.status === 'cancelled' && s.status !== 'completed') continue
      if (!isOwing(s, b.payment_plan as PaymentPlan, now)) continue
      const entry = entries.get(b.id) ?? { booking: b, sessions: [] }
      entry.sessions.push(s)
      entries.set(b.id, entry)
    }
    if (data.length < PAGE) break
  }

  return [...entries.values()].sort((a, b) => (a.booking.parents?.name ?? '').localeCompare(b.booking.parents?.name ?? ''))
}

export default async function OwingList() {
  const entries = await loadOwing()

  return (
    <section className="mb-10">
      <h2 className="text-lg font-semibold">Unpaid</h2>
      <p className="text-sm text-muted-foreground mb-3">
        Parents who pay per session appear here once a session has happened. Upfront and instalments appear until they&apos;re ticked off.
      </p>
      {!entries.length ? (
        <div className="bg-white rounded-2xl shadow-card p-8 text-center text-sm text-muted-foreground">Nobody owes anything.</div>
      ) : (
        <div className="bg-white rounded-2xl shadow-card divide-y divide-border">
          {entries.map(({ booking: b, sessions }) => {
            const tz = stateToTimezone(b.tutors?.state)
            return (
              <div key={b.id} className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium">{b.parents?.name ?? '—'}</p>
                    <p className="text-xs text-muted-foreground">
                      {b.students?.name ?? '—'} · {PLAN_LABELS[(b.payment_plan ?? 'session') as keyof typeof PLAN_LABELS]}
                    </p>
                  </div>
                  <Link href={`/admin/bookings/${b.id}`} className="text-xs text-muted-foreground hover:text-primary hover:underline shrink-0">
                    View enrolment →
                  </Link>
                </div>
                {b.payment_plan === 'instalments' && b.instalments_paid < b.instalments_total && (
                  <InstalmentTicks bookingId={b.id} total={b.instalments_total} paid={b.instalments_paid} />
                )}
                {sessions.length > 0 && (
                  <details>
                    <summary className="text-sm cursor-pointer">
                      {sessions.length} unpaid session{sessions.length !== 1 ? 's' : ''}
                    </summary>
                    <div className="mt-3 space-y-2">
                      <MarkPaid bookingId={b.id} unpaidCount={sessions.length} allowAll={b.payment_plan !== null} />
                      {sessions.map(s => (
                        <div key={s.id} className="flex items-center justify-between text-xs">
                          <span>{formatSessionDateShort(s.scheduled_at, tz)}</span>
                          <PaymentSelect sessionId={s.id} scheduledAt={s.scheduled_at} status={s.status}
                            paymentStatus={s.payment_status} plan={b.payment_plan} />
                        </div>
                      ))}
                    </div>
                  </details>
                )}
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}
