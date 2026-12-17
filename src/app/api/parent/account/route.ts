import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { z } from 'zod'

function isValidAuPhone(value: string): boolean {
  const digits = value.replace(/[\s\-().]/g, '')
  return /^(\+?61[2-9]\d{8}|0[2-9]\d{8})$/.test(digits)
}

const AU_TIMEZONES = [
  'Australia/Sydney', 'Australia/Brisbane', 'Australia/Adelaide',
  'Australia/Perth', 'Australia/Darwin', 'Australia/Hobart',
]

const Schema = z.object({
  name: z.string().min(1),
  phone: z.string().optional().refine(
    v => !v || isValidAuPhone(v),
    { message: 'Please enter a valid Australian phone number' }
  ),
  timezone: z.string().optional().refine(
    v => !v || AU_TIMEZONES.includes(v),
    { message: 'Invalid timezone' }
  ),
})

export async function PATCH(request: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorised' }, { status: 401 })

  const body = await request.json()
  const parsed = Schema.safeParse(body)
  if (!parsed.success) return NextResponse.json({ error: 'Invalid input' }, { status: 400 })

  const updates: Record<string, any> = { name: parsed.data.name }
  updates.phone = parsed.data.phone || null
  updates.timezone = parsed.data.timezone || null

  // Written with the service-role client: parents can't update their row directly (RLS).
  // Only the validated fields above are written, scoped to this user's own row.
  const admin = createAdminClient()
  const { error } = await admin
    .from('parents')
    .update(updates)
    .eq('user_id', user.id)

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  return NextResponse.json({ ok: true })
}
