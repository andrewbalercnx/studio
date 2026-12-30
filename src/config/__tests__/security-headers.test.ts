import { describe, expect, it } from 'vitest';
import { contentSecurityPolicy, posthogAssetsHost, securityHeaders } from '../security-headers';

const prod = {
  dev: false,
  useEmulator: false,
  emulatorHost: '127.0.0.1',
  firebaseProjectId: 'studio-6508342045-13669',
  posthogHost: 'https://eu.i.posthog.com',
};

function directive(csp: string, name: string): string[] {
  const found = csp.split('; ').find((d) => d.startsWith(`${name} `));
  return found ? found.split(' ').slice(1) : [];
}

describe('security headers', () => {
  it('sends the full set', () => {
    const keys = securityHeaders(prod).map((h) => h.key);
    expect(keys).toEqual([
      'Content-Security-Policy',
      'Strict-Transport-Security',
      'X-Content-Type-Options',
      'X-Frame-Options',
      'Referrer-Policy',
      'Permissions-Policy',
    ]);
  });

  it('keeps the camera and microphone for this site only', () => {
    const pp = securityHeaders(prod).find((h) => h.key === 'Permissions-Policy')!.value;
    expect(pp).toContain('camera=(self)');
    expect(pp).toContain('microphone=(self)');
    expect(pp).toContain('geolocation=()');
  });

  it('allows Firebase, PostHog and Google Fonts and nothing else for scripts and fetches', () => {
    const csp = contentSecurityPolicy(prod);
    expect(directive(csp, 'script-src')).toEqual([
      "'self'",
      "'unsafe-inline'",
      'https://apis.google.com',
      'https://eu-assets.i.posthog.com',
    ]);
    expect(directive(csp, 'connect-src')).toEqual([
      "'self'",
      'data:',
      'blob:',
      'https://*.googleapis.com',
      'https://eu.i.posthog.com',
      'https://eu-assets.i.posthog.com',
    ]);
    expect(directive(csp, 'frame-src')).toEqual(["'self'", 'https://studio-6508342045-13669.firebaseapp.com']);
    expect(directive(csp, 'frame-ancestors')).toEqual(["'none'"]);
    expect(directive(csp, 'object-src')).toEqual(["'none'"]);
  });

  it('adds eval only in dev and the emulators only in the e2e build', () => {
    expect(contentSecurityPolicy(prod)).not.toContain('unsafe-eval');
    expect(contentSecurityPolicy(prod)).not.toContain('127.0.0.1');
    expect(directive(contentSecurityPolicy({ ...prod, dev: true }), 'script-src')).toContain("'unsafe-eval'");
    expect(directive(contentSecurityPolicy({ ...prod, useEmulator: true }), 'connect-src')).toContain('http://127.0.0.1:*');
  });

  it('derives the PostHog assets host', () => {
    expect(posthogAssetsHost('https://us.i.posthog.com')).toBe('https://us-assets.i.posthog.com');
    expect(posthogAssetsHost('https://analytics.example.com')).toBeNull();
  });
});
