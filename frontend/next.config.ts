import path from 'path';
import type { NextConfig } from 'next';

const BACKEND_URL = (process.env.BACKEND_URL ?? 'http://localhost:3000').replace(/\/$/, '');

const nextConfig: NextConfig = {
  // This folder is the app root (a stray package-lock.json one level up must not confuse Next.js)
  outputFileTracingRoot: path.join(__dirname),
  /**
   * The browser calls /api/... on this site and Next.js forwards it to the NestJS backend.
   * Same site = the backend's httpOnly login cookies are sent with every call, no CORS setup.
   * Route handlers in src/app/api (like /api/auth/renew) are checked first.
   */
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${BACKEND_URL}/api/:path*` }];
  },
  images: {
    // Hotel photos, logos and post images are served by the backend under /api/...
    remotePatterns: [{ protocol: 'http', hostname: 'localhost', port: '3000', pathname: '/api/**' }],
  },
};

export default nextConfig;
