import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { paymentState, type PaymentPlan } from '@/lib/session-payment'
import { z } from 'zod'

const Schema = z.object({ count: z.number().int().min(1).optional() })

// Marks the next `count` unpaid sessions as paid, earliest first, or all of them
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorised' }, { status: 401 })
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()
  if (profile?.role !== 'admin') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const parsed = Schema.safeParse(await request.json())
  if (!parsed.success) return NextResponse.json({ error: 'Invalid input' }, { status: 400 })

  const admin = createAdminClient()
  const [bookingRes, sessionsRes] = await Promise.all([
    admin.from('bookings').select('payment_plan').eq('id', id).single(),
    admin.from('sessions').select('id, scheduled_at, status, payment_status')
      .eq('booking_id', id).order('scheduled_at', { ascending: true }),
  ])
  if (bookingRes.error) return NextResponse.json({ error: 'Enrolment not found' }, { status: 404 })
  if (sessionsRes.error) return NextResponse.json({ error: sessionsRes.error.message }, { status: 500 })

  const plan = bookingRes.data.payment_plan as PaymentPlan
  const ids = sessionsRes.data
    .filter(s => paymentState(s, plan) === 'unpaid')
    .slice(0, parsed.data.count)
    .map(s => s.id)
  if (!ids.length) return NextResponse.json({ error: 'There are no unpaid sessions' }, { status: 400 })

  const { error } = await admin.from('sessions').update({ payment_status: 'paid' }).in('id', ids)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true, marked: ids.length })
}
