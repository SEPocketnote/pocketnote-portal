import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { toZonedDatetimeInput, toUtcFromZoned } from '@/lib/timezone'
import { z } from 'zod'

const Schema = z.object({
  status: z.enum(['pending', 'confirmed', 'completed', 'cancelled']).optional(),
  action: z.enum(['cancel_enrolment']).optional(),
  tutorId: z.string().uuid().optional(),
  futureSessionTime: z.string().optional(), // HH:MM in tutor local time
  timezone: z.string().optional(),
  paymentPlan: z.enum(['session', 'upfront', 'instalments']).optional(),
  instalmentsTotal: z.number().int().min(2).max(12).optional(),
  instalmentsPaid: z.number().int().min(0).max(12).optional(),
})

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorised' }, { status: 401 })
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()
  if (profile?.role !== 'admin') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const body = await request.json()
  const parsed = Schema.safeParse(body)
  if (!parsed.success) return NextResponse.json({ error: 'Invalid input' }, { status: 400 })

  const admin = createAdminClient()
  const d = parsed.data

  // Cancel enrolment: cancel booking + all future scheduled sessions
  if (d.action === 'cancel_enrolment') {
    const now = new Date().toISOString()
    const [bookingRes, sessionsRes] = await Promise.all([
      admin.from('bookings').update({ status: 'cancelled' }).eq('id', id),
      admin.from('sessions')
        .update({ status: 'cancelled' })
        .eq('booking_id', id)
        .eq('status', 'scheduled')
        .gte('scheduled_at', now),
    ])
    if (bookingRes.error) return NextResponse.json({ error: bookingRes.error.message }, { status: 500 })
    if (sessionsRes.error) return NextResponse.json({ error: sessionsRes.error.message }, { status: 500 })
    return NextResponse.json({ ok: true })
  }

  // Change how the enrolment is paid for
  if (d.paymentPlan) {
    const onInstalments = d.paymentPlan === 'instalments'
    if (onInstalments && !d.instalmentsTotal) {
      return NextResponse.json({ error: 'Enter the number of instalments' }, { status: 400 })
    }
    const { data: before } = await admin.from('bookings').select('payment_plan').eq('id', id).single()
    if (!before) return NextResponse.json({ error: 'Enrolment not found' }, { status: 404 })
    const { error } = await admin.from('bookings').update({
      payment_plan: d.paymentPlan === 'session' ? null : d.paymentPlan,
      instalments_total: onInstalments ? d.instalmentsTotal : null,
      instalments_paid: onInstalments ? Math.min(d.instalmentsPaid ?? 0, d.instalmentsTotal!) : 0,
    }).eq('id', id)
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    if ((before.payment_plan ?? 'session') === d.paymentPlan) return NextResponse.json({ ok: true })

    // Instalments cover the sessions as a whole, so they stop showing as unpaid one
    // by one. Going upfront, the sessions still to come are owed now.
    const sessions = admin.from('sessions')
    const { error: sessionsError } = onInstalments
      ? await sessions.update({ payment_status: null }).eq('booking_id', id).eq('payment_status', 'pending')
      : d.paymentPlan === 'upfront'
        ? await sessions.update({ payment_status: 'pending' }).eq('booking_id', id)
            .is('payment_status', null).eq('status', 'scheduled').gt('scheduled_at', new Date().toISOString())
        : { error: null }
    if (sessionsError) return NextResponse.json({ error: sessionsError.message }, { status: 500 })
    return NextResponse.json({ ok: true })
  }

  // Tick instalments off
  if (d.instalmentsPaid !== undefined) {
    const { data: updated, error } = await admin.from('bookings')
      .update({ instalments_paid: d.instalmentsPaid })
      .eq('id', id).eq('payment_plan', 'instalments').gte('instalments_total', d.instalmentsPaid)
      .select('id')
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    if (!updated.length) return NextResponse.json({ error: 'That is more than the number of instalments' }, { status: 400 })
    return NextResponse.json({ ok: true })
  }

  // Reassign tutor
  if (d.tutorId) {
    const { error } = await admin.from('bookings').update({ tutor_id: d.tutorId }).eq('id', id)
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ ok: true })
  }

  // Update future session time
  if (d.futureSessionTime && d.timezone) {
    const now = new Date().toISOString()
    const { data: futureSessions, error: fetchError } = await admin
      .from('sessions')
      .select('id, scheduled_at')
      .eq('booking_id', id)
      .eq('status', 'scheduled')
      .gte('scheduled_at', now)

    if (fetchError) return NextResponse.json({ error: fetchError.message }, { status: 500 })

    const updates = (futureSessions ?? []).map(s => {
      const localDatetime = toZonedDatetimeInput(s.scheduled_at, d.timezone!)
      const datePart = localDatetime.slice(0, 10) // YYYY-MM-DD
      const newLocalDatetime = `${datePart}T${d.futureSessionTime}`
      const newUtc = toUtcFromZoned(newLocalDatetime, d.timezone!)
      return admin
        .from('sessions')
        .update({ scheduled_at: newUtc.toISOString() })
        .eq('id', s.id)
    })

    const results = await Promise.all(updates)
    const failed = results.find(r => r.error)
    if (failed?.error) return NextResponse.json({ error: failed.error.message }, { status: 500 })
    return NextResponse.json({ ok: true })
  }

  // Plain status update
  if (d.status) {
    const { error } = await admin.from('bookings').update({ status: d.status }).eq('id', id)
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({ ok: true })
}
