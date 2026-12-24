import { cache } from 'react'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'

// Call this first in every admin page, before loading any data.
// The check in the admin layout isn't enough: Next.js renders the page
// alongside the layout, so the page's data is sent even when the layout
// redirects, and a request can skip the layout altogether.
export const requireAdmin = cache(async () => {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()
  if (profile?.role !== 'admin') redirect('/login')

  return user
})
