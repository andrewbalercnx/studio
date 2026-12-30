
import type {NextConfig} from 'next';
import { execSync } from 'child_process';
import { securityHeaders } from './src/config/security-headers';
import { firebaseConfig } from './src/firebase/config';

// Get git commit SHA at build time.
// Precedence: GIT_COMMIT_SHA env (set by Docker build-arg in CI, where there
// is no .git directory) → `git rev-parse` (local / App Hosting builds) →
// 'unknown'.
let gitCommitSha = process.env.GIT_COMMIT_SHA?.trim() || 'unknown';
if (gitCommitSha === 'unknown') {
  try {
    gitCommitSha = execSync('git rev-parse --short HEAD').toString().trim();
  } catch {
    // Ignore errors (e.g., not a git repo)
  }
}

// Only ignore TypeScript errors in development/preview environments
// Production builds should fail on type errors to catch issues early
const shouldIgnoreTypeErrors = process.env.NODE_ENV !== 'production' ||
  process.env.IGNORE_BUILD_ERRORS === 'true';

const nextConfig: NextConfig = {
  env: {
    NEXT_PUBLIC_GIT_COMMIT_SHA: gitCommitSha,
  },
  // Don't announce the framework (X-Powered-By: Next.js).
  poweredByHeader: false,
  // Enable standalone output for Docker deployment
  output: 'standalone',
  // Transpile workspace packages so they work with Next.js bundler
  transpilePackages: ['@storypic/api-client', '@storypic/shared-types'],
  // Loaded from node_modules at runtime, not bundled: the Cloud Tasks client
  // reads its JSON config through a computed require, which the bundler turns
  // into "Cannot find module as expression is too dynamic" (no job could be
  // dispatched).
  serverExternalPackages: ['@google-cloud/tasks', 'google-gax'],
  // ...and file tracing cannot follow those computed requires either, so the
  // standalone output must be told to ship the JSON they load.
  outputFileTracingIncludes: {
    '/api/**/*': ['./node_modules/@google-cloud/tasks/build/**/*.json'],
  },
  // Configure Turbopack to use correct workspace root (silences lockfile warning)
  turbopack: {
    root: '.',
  },
  typescript: {
    // In production, type errors will fail the build unless IGNORE_BUILD_ERRORS is set
    ignoreBuildErrors: shouldIgnoreTypeErrors,
  },
  // The old kids app moved into the one child app (`/child`); installed apps and saved links land
  // on Who's reading.
  async redirects() {
    return [
      { source: '/kids', destination: '/child', permanent: true },
      { source: '/kids/:path*', destination: '/child', permanent: true },
      // The parent's stories list lives on each child's page now (/parent/children/{id}/stories).
      { source: '/stories', destination: '/parent', permanent: true },
    ];
  },
  // Security headers on every route (src/config/security-headers.ts). They include
  // frame-ancestors 'none' and X-Frame-Options DENY, so no page can be framed.
  async headers() {
    return [
      {
        source: '/:path*',
        headers: securityHeaders({
          dev: process.env.NODE_ENV === 'development',
          useEmulator: process.env.NEXT_PUBLIC_FIREBASE_USE_EMULATOR === 'true',
          emulatorHost: process.env.NEXT_PUBLIC_FIREBASE_EMULATOR_HOST || '127.0.0.1',
          firebaseProjectId: firebaseConfig.projectId!,
          posthogHost: process.env.NEXT_PUBLIC_POSTHOG_HOST ?? 'https://eu.i.posthog.com',
        }),
      },
      {
        // The MCP consent page sends no referrer, so the authorization code never leaves in one.
        source: '/oauth/:path*',
        headers: [{ key: 'Referrer-Policy', value: 'no-referrer' }],
      },
    ];
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'placehold.co',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'images.unsplash.com',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'picsum.photos',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'firebasestorage.googleapis.com',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'storage.googleapis.com',
        port: '',
        pathname: '/**',
      }
    ]
  }
}
export default nextConfig;
