/**
 * Security response headers for every route, returned from next.config.ts `headers()`.
 *
 * The Content-Security-Policy lists only the origins the browser really talks to:
 * - Firebase Auth, Firestore and Storage: https://*.googleapis.com (identitytoolkit, securetoken,
 *   firestore, firebasestorage, storage). On mobile Safari the Auth SDK preloads its helper iframe
 *   from {projectId}.firebaseapp.com and the gapi loader from apis.google.com.
 * - PostHog (only after consent): the ingest host and its assets host, which serves the SDK's
 *   lazily loaded extensions.
 * - Google Fonts: the stylesheet from fonts.googleapis.com and the files from fonts.gstatic.com.
 * Stripe Checkout and the OAuth return are top-level navigations, which CSP does not govern.
 *
 * script-src keeps 'unsafe-inline' because App Router pages stream their data in inline scripts
 * and a nonce would force every page to render per request, giving up the prerendered pages.
 * Images and audio may come from any https origin (story pictures, signed Storage URLs, imported
 * reference images); scripts, frames and fetches may not.
 */

export type SecurityHeaderOptions = {
  /** `next dev` needs eval and a websocket for hot reload. */
  dev: boolean;
  /** The e2e build talks to the Firebase emulators over plain http on 127.0.0.1. */
  useEmulator: boolean;
  emulatorHost: string;
  firebaseProjectId: string;
  posthogHost: string;
};

/** The assets host PostHog serves its extensions from (eu.i.posthog.com → eu-assets.i.posthog.com). */
export function posthogAssetsHost(host: string): string | null {
  try {
    const url = new URL(host);
    const match = url.hostname.match(/^([a-z]+)\.i\.posthog\.com$/);
    return match ? `https://${match[1]}-assets.i.posthog.com` : null;
  } catch {
    return null;
  }
}

function origin(value: string): string | null {
  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
}

export function contentSecurityPolicy(opts: SecurityHeaderOptions): string {
  const posthog = origin(opts.posthogHost);
  const posthogAssets = posthogAssetsHost(opts.posthogHost);
  const emulator = opts.useEmulator ? [`http://${opts.emulatorHost}:*`, `ws://${opts.emulatorHost}:*`] : [];

  const directives: Record<string, (string | null)[]> = {
    'default-src': ["'self'"],
    'script-src': [
      "'self'",
      "'unsafe-inline'",
      opts.dev ? "'unsafe-eval'" : null,
      'https://apis.google.com',
      posthogAssets,
    ],
    'style-src': ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
    'font-src': ["'self'", 'data:', 'https://fonts.gstatic.com'],
    'img-src': ["'self'", 'data:', 'blob:', 'https:', ...(opts.useEmulator ? [`http://${opts.emulatorHost}:*`] : [])],
    'media-src': ["'self'", 'data:', 'blob:', 'https:', ...(opts.useEmulator ? [`http://${opts.emulatorHost}:*`] : [])],
    'connect-src': [
      "'self'",
      // The family review PDF fetches the cover picture, which can be a data: URL.
      'data:',
      'blob:',
      'https://*.googleapis.com',
      posthog,
      posthogAssets,
      ...(opts.dev ? ['ws:'] : []),
      ...emulator,
    ],
    'frame-src': ["'self'", `https://${opts.firebaseProjectId}.firebaseapp.com`],
    'worker-src': ["'self'", 'blob:'],
    'manifest-src': ["'self'"],
    'object-src': ["'none'"],
    'base-uri': ["'self'"],
    'form-action': ["'self'"],
    'frame-ancestors': ["'none'"],
  };

  return Object.entries(directives)
    .map(([name, sources]) => [name, ...new Set(sources.filter((s): s is string => !!s))].join(' '))
    .join('; ');
}

export function securityHeaders(opts: SecurityHeaderOptions): { key: string; value: string }[] {
  return [
    { key: 'Content-Security-Policy', value: contentSecurityPolicy(opts) },
    // Two years; storypic.rcnx.io has no plain-http subdomains. Not preloaded: preload is for the
    // registrable domain (rcnx.io), which other projects serve.
    { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'X-Frame-Options', value: 'DENY' },
    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    // Microphone: recording the parent's voice. Camera: taking a child's photo (the file input's
    // capture). Nothing else asks for a device or the location.
    {
      key: 'Permissions-Policy',
      value: 'camera=(self), microphone=(self), geolocation=(), payment=(), usb=(), browsing-topics=()',
    },
  ];
}
