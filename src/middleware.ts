import { createServerClient, type CookieMethodsServer } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

export async function middleware(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request })

  const cookieMethods: CookieMethodsServer = {
    getAll() {
      return request.cookies.getAll()
    },
    setAll(cookiesToSet) {
      cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
      supabaseResponse = NextResponse.next({ request })
      cookiesToSet.forEach(({ name, value, options }) =>
        supabaseResponse.cookies.set(name, value, options),
      )
    },
  }

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { cookies: cookieMethods },
  )

  // Refresh the session if needed. getClaims checks the token's signature here
  // instead of asking Supabase each time; pages still do the full check.
  const { data, error } = await supabase.auth.getClaims()

  // No session at all: go straight to login. On an error, carry on and let the
  // page's own check decide, so a network blip doesn't sign anyone out.
  if (!data && !error && /^\/(admin|tutor|parent)(\/|$)/.test(request.nextUrl.pathname)) {
    return NextResponse.redirect(new URL('/login', request.url))
  }

  // Track when admin last viewed the invoices list
  if (request.nextUrl.pathname === '/admin/invoices') {
    supabaseResponse.cookies.set('invoices_last_seen', new Date().toISOString(), {
      path: '/',
      httpOnly: true,
      maxAge: 60 * 60 * 24 * 365,
      sameSite: 'lax',
    })
  }

  return supabaseResponse
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)'],
}
