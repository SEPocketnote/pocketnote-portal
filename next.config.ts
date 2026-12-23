import type { NextConfig } from 'next'

const OLD_HOST = 'portal.pocketnote.com.au'
const NEW_ORIGIN = 'https://portal.edgetutors.com.au'

const nextConfig: NextConfig = {
  // Send people from the old portal address to the new one.
  // /api/ must keep answering on the old host: Stripe webhooks and cron jobs
  // don't follow redirects, and the website's booking form fails CORS if
  // redirected. /_next/ stays so pages already open keep loading.
  // Temporary (307) so browsers don't cache it and it can be rolled back.
  async redirects() {
    return [
      {
        source: '/:path((?!api/|_next/).*)',
        has: [{ type: 'host', value: OLD_HOST }],
        destination: `${NEW_ORIGIN}/:path`,
        permanent: false,
      },
    ]
  },
  serverExternalPackages: ['@react-pdf/renderer'],
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '*.supabase.co',
      },
    ],
  },
}

export default nextConfig
