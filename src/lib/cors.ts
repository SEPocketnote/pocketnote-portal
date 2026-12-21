// The old domain stays until the marketing site has moved.
const ALLOWED_ORIGINS = [
  'https://edgetutors.com.au',
  'https://www.edgetutors.com.au',
  'https://pocketnote.com.au',
]

export function corsHeaders(request: Request, methods: string): Record<string, string> {
  const origin = request.headers.get('origin') ?? ''
  return {
    'Access-Control-Allow-Origin': ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0],
    'Access-Control-Allow-Methods': methods,
    'Access-Control-Allow-Headers': 'Content-Type',
    Vary: 'Origin',
  }
}
