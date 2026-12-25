import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { stateToTimezone, toUtcFromZoned } from '@/lib/timezone'
import { sessionLocalDates } from '@/lib/session-dates'
import { z } from 'zod'

const Schema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('add'),
    count: z.number().int().min(1).max(60),
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    time: z.string().regex(/^\d{2}:\d{2}$/), // in the tutor's timezone
    paymentStatus: z.enum(['pending', 'paid', 'waived']),
  }),
  z.object({ action: z.literal('remove'), count: z.number().int().min(1).max(200) }),
])

// Adds sessions to an enrolment, or removes the last ones. Nobody is emailed.
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorised' }, { status: 401 })
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()
  if (profile?.role !== 'admin') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const parsed = Schema.safeParse(await request.json())
  if (!parsed.success) return NextResponse.json({ error: 'Invalid input' }, { status: 400 })
  const d = parsed.data

  const admin = createAdminClient()
  const { data: booking } = await admin
    .from('bookings')
    .select('id, status, schedule_type, sessions_count, duration_minutes, tutors ( state )')
    .eq('id', id)
    .single()
  if (!booking) return NextResponse.json({ error: 'Enrolment not found' }, { status: 404 })

  let changed = 0

  if (d.action === 'add') {
    if (booking.status === 'cancelled') {
      return NextResponse.json({ error: 'This enrolment is cancelled' }, { status: 400 })
    }
    const { data: last } = await admin
      .from('sessions')
      .select('duration_minutes')
      .eq('booking_id', id)
      .neq('status', 'cancelled')
      .order('scheduled_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    const tz = stateToTimezone((booking.tutors as any)?.state)
    const rows = sessionLocalDates({
      startDate: d.startDate,
      intervalWeeks: booking.schedule_type === 'fortnightly' ? 2 : 1,
      count: d.count,
    }).map(date => ({
      booking_id: id,
      scheduled_at: toUtcFromZoned(`${date}T${d.time}`, tz).toISOString(),
      status: 'scheduled',
      duration_minutes: last?.duration_minutes ?? booking.duration_minutes ?? 60,
      payment_status: d.paymentStatus,
    }))

    // Don't double-book a slot this enrolment already has
    const { data: clash, error: clashError } = await admin
      .from('sessions')
      .select('id')
      .eq('booking_id', id)
      .neq('status', 'cancelled')
      .in('scheduled_at', rows.map(r => r.scheduled_at))
      .limit(1)
    if (clashError) return NextResponse.json({ error: clashError.message }, { status: 500 })
    if (clash.length) {
      return NextResponse.json({ error: 'This enrolment already has a session at one of those times' }, { status: 400 })
    }

    const { error } = await admin.from('sessions').insert(rows)
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    changed = rows.length
  } else {
    const { data: lastSessions, error: findError } = await admin
      .from('sessions')
      .select('id')
      .eq('booking_id', id)
      .eq('status', 'scheduled')
      .gt('scheduled_at', new Date().toISOString())
      .order('scheduled_at', { ascending: false })
      .limit(d.count)
    if (findError) return NextResponse.json({ error: findError.message }, { status: 500 })
    if (!lastSessions.length) return NextResponse.json({ error: 'There are no future sessions to remove' }, { status: 400 })

    const { error } = await admin.from('sessions').update({ status: 'cancelled' }).in('id', lastSessions.map(s => s.id))
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    changed = -lastSessions.length
  }

  // Ongoing enrolments have no fixed number to keep in step
  if (booking.sessions_count) {
    const { error } = await admin.from('bookings')
      .update({ sessions_count: Math.max(1, booking.sessions_count + changed) }).eq('id', id)
    if (error) console.error('[sessions] sessions_count update failed:', error)
  }

  return NextResponse.json({ ok: true, changed })
}
