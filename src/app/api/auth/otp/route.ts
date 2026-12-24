import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { z } from 'zod'

const Schema = z.object({ email: z.string().email() })

export async function POST(request: Request) {
  const body = await request.json()
  const parsed = Schema.safeParse(body)
  if (!parsed.success) return NextResponse.json({ error: 'Invalid email' }, { status: 400 })

  const { email } = parsed.data
  const normalised = email.toLowerCase().trim()

  const allowed = await isAuthorisedEmail(normalised)

  // Always return the same message regardless — don't reveal whether email exists
  if (!allowed) {
    return NextResponse.json({ ok: true })
  }

  // Make sure an auth account exists for this allowlisted email, so login keeps
  // working when public sign-ups are disabled in Supabase.
  await ensureAuthUser(normalised)

  const supabase = await createClient()
  await supabase.auth.signInWithOtp({
    email: normalised,
    options: {
      emailRedirectTo: `${process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000'}/auth/confirm`,
    },
  })

  return NextResponse.json({ ok: true })
}

// Creates the auth user with the service role if it doesn't exist yet.
// An "already registered" error just means the account exists, which is fine.
async function ensureAuthUser(email: string) {
  const admin = createAdminClient()
  const { error } = await admin.auth.admin.createUser({ email, email_confirm: true })
  if (error && error.code !== 'email_exists' && !error.message?.includes('already been registered')) {
    console.error('[auth/otp] could not ensure auth user:', error.message)
  }
}

async function isAuthorisedEmail(email: string): Promise<boolean> {
  // Admin list from env
  const adminEmails = (process.env.ADMIN_EMAILS ?? '')
    .split(',')
    .map((e) => e.toLowerCase().trim())
    .filter(Boolean)

  if (adminEmails.includes(email)) return true

  // Check parents and tutors tables using service role (bypasses RLS)
  const admin = createAdminClient()
  const [{ data: parent }, { data: tutor }] = await Promise.all([
    admin.from('parents').select('id').eq('email', email).maybeSingle(),
    admin.from('tutors').select('id').eq('email', email).maybeSingle(),
  ])

  return !!(parent || tutor)
}
