import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { stateToTimezone, toUtcFromZoned } from '@/lib/timezone'
import { sendNoticeEmail } from '@/lib/brevo'
import { z } from 'zod'

const Schema = z.object({
  dayOfWeek: z.number().int().min(1).max(7),       // 1=Mon, 7=Sun
  time: z.string().regex(/^\d{2}:\d{2}$/),          // HH:MM in tutor's TZ
  durationMinutes: z.number().int().min(15),
  notify: z.boolean(),
})

function computeNewScheduledAt(
  currentScheduledAt: string,
  targetDayOfWeek: number,
  targetTime: string,
  tz: string,
): string {
  // Get the local date of the current session in the tutor's timezone
  const localDate = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date(currentScheduledAt))
  const [year, month, day] = localDate.split('-').map(Number)

  // Find the Monday of the same Mon–Sun week
  const jsDate = new Date(year, month - 1, day)
  const currentIsoDay = jsDate.getDay() === 0 ? 7 : jsDate.getDay() // JS Sun=0 → ISO 7
  const mondayDate = new Date(year, month - 1, day - (currentIsoDay - 1))

  // Target date = monday + (targetDayOfWeek - 1) days
  const targetDate = new Date(
    mondayDate.getFullYear(),
    mondayDate.getMonth(),
    mondayDate.getDate() + (targetDayOfWeek - 1),
  )

  const [hours, minutes] = targetTime.split(':').map(Number)
  const yy = targetDate.getFullYear()
  const mm = String(targetDate.getMonth() + 1).padStart(2, '0')
  const dd = String(targetDate.getDate()).padStart(2, '0')
  const hh = String(hours).padStart(2, '0')
  const min = String(minutes).padStart(2, '0')

  return toUtcFromZoned(`${yy}-${mm}-${dd}T${hh}:${min}`, tz).toISOString()
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorised' }, { status: 401 })
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()
  if (profile?.role !== 'admin') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const body = await request.json()
  const parsed = Schema.safeParse(body)
  if (!parsed.success) return NextResponse.json({ error: 'Invalid input' }, { status: 400 })

  const { dayOfWeek, time, durationMinutes, notify } = parsed.data
  const admin = createAdminClient()

  const { data: booking } = await admin
    .from('bookings')
    .select(`
      id,
      tutors ( state, legal_name, preferred_name, email ),
      students ( name ),
      parents ( name, email )
    `)
    .eq('id', id)
    .single()

  if (!booking) return NextResponse.json({ error: 'Booking not found' }, { status: 404 })

  const tutor = booking.tutors as any
  const tz = stateToTimezone(tutor?.state)
  const now = new Date().toISOString()

  const { data: futureSessions } = await admin
    .from('sessions')
    .select('id, scheduled_at')
    .eq('booking_id', id)
    .eq('status', 'scheduled')
    .gt('scheduled_at', now)
    .order('scheduled_at', { ascending: true })

  if (!futureSessions?.length) {
    return NextResponse.json({ error: 'No future scheduled sessions found' }, { status: 400 })
  }

  // Update each session to its new day/time (same Mon–Sun week, new day + time in tutor TZ)
  for (const session of futureSessions) {
    const newScheduledAt = computeNewScheduledAt(session.scheduled_at, dayOfWeek, time, tz)
    const { error } = await admin
      .from('sessions')
      .update({ scheduled_at: newScheduledAt, duration_minutes: durationMinutes })
      .eq('id', session.id)
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  }

  if (notify) {
    const DAY_NAMES = ['', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
    const dayName = DAY_NAMES[dayOfWeek]
    const [hh] = time.split(':').map(Number)
    const period = hh < 12 ? 'am' : 'pm'
    const displayHour = hh % 12 || 12
    const displayMinutes = time.split(':')[1]
    const displayTime = `${displayHour}:${displayMinutes}${period}`
    const studentName = (booking.students as any)?.name ?? 'your student'
    const count = futureSessions.length
    const message = `Your sessions for ${studentName} have been rescheduled to ${dayName}s at ${displayTime}. This applies to your next ${count} session${count !== 1 ? 's' : ''}.`

    try {
      const parent = booking.parents as any
      await Promise.all([
        tutor?.email && sendNoticeEmail({
          recipientName: tutor.legal_name,
          recipientEmail: tutor.email,
          message,
          type: 'info',
        }),
        parent?.email && sendNoticeEmail({
          recipientName: parent.name,
          recipientEmail: parent.email,
          message,
          type: 'info',
        }),
      ])
    } catch (emailErr) {
      console.error('[reschedule-sessions] notification email failed:', emailErr)
    }
  }

  return NextResponse.json({ ok: true, updated: futureSessions.length })
}
