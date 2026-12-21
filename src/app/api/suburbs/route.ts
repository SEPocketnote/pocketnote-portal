import { NextResponse } from 'next/server'

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': 'https://pocketnote.com.au',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
}

const STATE_MAP: Record<string, string> = {
  'New South Wales': 'NSW',
  'Victoria': 'VIC',
  'Queensland': 'QLD',
  'South Australia': 'SA',
  'Western Australia': 'WA',
  'Tasmania': 'TAS',
  'Australian Capital Territory': 'ACT',
  'Northern Territory': 'NT',
}

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS_HEADERS })
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const q = searchParams.get('q')?.trim()
  if (!q || q.length < 2) return NextResponse.json([], { headers: CORS_HEADERS })

  const params = new URLSearchParams({
    q: `${q}, Australia`,
    countrycodes: 'au',
    addressdetails: '1',
    format: 'json',
    limit: '10',
  })

  const res = await fetch(`https://nominatim.openstreetmap.org/search?${params}`, {
    headers: {
      'User-Agent': 'Edge Tutors Portal (pocketnote.com.au)',
      'Accept-Language': 'en',
    },
    next: { revalidate: 3600 },
  })

  if (!res.ok) return NextResponse.json([], { headers: CORS_HEADERS })

  const results: any[] = await res.json()

  const seen = new Set<string>()
  const suburbs = results
    .filter(r => {
      const a = r.address
      const name = a?.suburb || a?.town || a?.village || a?.city_district || a?.hamlet
      return name && a?.postcode && a?.state && STATE_MAP[a.state]
    })
    .map(r => {
      const a = r.address
      return {
        suburb: a.suburb || a.town || a.village || a.city_district || a.hamlet,
        state: STATE_MAP[a.state],
        postcode: a.postcode,
      }
    })
    .filter(s => {
      const key = `${s.suburb}-${s.postcode}`
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })

  return NextResponse.json(suburbs, { headers: CORS_HEADERS })
}
