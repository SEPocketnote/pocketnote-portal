import { NextResponse } from 'next/server'
import { corsHeaders } from '@/lib/cors'
import { createAdminClient } from '@/lib/supabase/admin'
import { createBrevoDeal, sendEnquiryNotification, upsertBrevoContact } from '@/lib/brevo'
import { sendMetaLeadEvent } from '@/lib/meta-capi'
import { z } from 'zod'

export async function OPTIONS(request: Request) {
  const CORS_HEADERS = corsHeaders(request, 'POST, OPTIONS')
  return new Response(null, { status: 204, headers: CORS_HEADERS })
}

const EnquirySchema = z.object({
  parentName: z.string().min(1).max(200),
  email: z.string().max(320).email(),
  phone: z.string().max(50).optional(),
  studentName: z.string().min(1).max(200),
  yearLevel: z.string().min(1).max(100),
  subjects: z.array(z.string().max(200)).min(1).max(50),
  location: z.string().min(1).max(500),
  postcode: z.string().max(20).optional(),
  modePreference: z.enum(['in-person', 'online', 'either']),
  preferredDays: z.array(z.string().max(100)).max(50).optional(),
  preferredTimes: z.string().max(2000).optional(),
  howHeard: z.string().max(2000).optional(),
  eventId: z.string().uuid().optional(),
})

export async function POST(request: Request) {
  const CORS_HEADERS = corsHeaders(request, 'POST, OPTIONS')
  const body = await request.json()
  const parsed = EnquirySchema.safeParse(body)

  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid input' }, { status: 400, headers: CORS_HEADERS })
  }

  const data = parsed.data
  const admin = createAdminClient()

  const { error: dbError } = await admin.from('enquiries').insert({
    parent_name: data.parentName,
    email: data.email,
    phone: data.phone,
    student_name: data.studentName,
    year_level: data.yearLevel,
    subjects: data.subjects,
    location: data.location,
    postcode: data.postcode ?? null,
    mode_preference: data.modePreference,
    preferred_days: data.preferredDays,
    preferred_times: data.preferredTimes,
    how_heard: data.howHeard,
    status: 'new',
  })

  if (dbError) {
    console.error('[enquiry] db error:', dbError)
    return NextResponse.json({ error: 'Failed to save enquiry' }, { status: 500, headers: CORS_HEADERS })
  }

  // Notify admin — awaited so it completes before the function returns
  try {
    await sendEnquiryNotification(data)
  } catch (err) {
    console.error('[enquiry] notification email failed:', err)
  }

  // CRM sync — fire-and-forget, non-critical
  ;(async () => {
    await upsertBrevoContact({
      email: data.email,
      firstName: data.parentName.split(' ')[0],
      lastName: data.parentName.split(' ').slice(1).join(' '),
      listIds: [Number(process.env.BREVO_ENQUIRY_LIST_ID)],
      attributes: {
        PHONE: data.phone,
        STUDENT_NAME: data.studentName,
        YEAR_LEVEL: data.yearLevel,
        SUBJECTS: data.subjects.join(', '),
        LOCATION: data.location,
        MODE_PREFERENCE: data.modePreference,
      },
    })
    await createBrevoDeal({ name: data.parentName, email: data.email })
  })().catch(err => console.error('[enquiry] crm sync failed:', err))

  // Meta CAPI — fire-and-forget, non-critical
  sendMetaLeadEvent({
    email: data.email,
    phone: data.phone,
    firstName: data.parentName.split(' ')[0],
    eventId: data.eventId,
    clientIp: request.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? undefined,
    userAgent: request.headers.get('user-agent') ?? undefined,
  }).catch(err => console.error('[enquiry] meta capi failed:', err))

  return NextResponse.json({ ok: true }, { headers: CORS_HEADERS })
}
