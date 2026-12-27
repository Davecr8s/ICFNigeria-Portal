import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  // It reads its own files from its folder.
  serverExternalPackages: ['pdfkit'],
  // AGENTS.md is maintained by hand. By default `next dev` writes its own instructions into it.
  agentRules: false,
  experimental: {
    agentUpgrade: false,
    // src/proxy.ts sees every request. The largest file is 10 MB, and the form around it needs room.
    proxyClientMaxBodySize: '11mb',
  },
  // The Content-Security-Policy is set per request in src/proxy.ts.
  async headers() {
    return [
      {
        // The logo and the approved photographs only. Everything else is private or changes.
        source: '/:folder(brand|hero)/:file*',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=86400, stale-while-revalidate=604800' },
        ],
      },
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
          // Browsers ignore this header over plain HTTP, so it is safe locally.
          { key: 'Strict-Transport-Security', value: 'max-age=31536000' },
        ],
      },
    ];
  },
};

export default nextConfig;
