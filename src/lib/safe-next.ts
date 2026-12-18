/**
 * Where to go after signing in or up: `?next=` when it is a path on this site (e.g. `/gift/STORY-…`
 * from a gift card link), else home. Anything else (`//host`, `https://…`) is ignored, so the
 * parameter can't send someone to another site.
 */
export function safeNext(search: string): string {
  const next = new URLSearchParams(search).get('next');
  return next && next.startsWith('/') && !next.startsWith('//') && !next.startsWith('/\\') ? next : '/';
}

/** A sign-in or sign-up link that keeps `next`. */
export function withNext(path: string, next: string): string {
  return next === '/' ? path : `${path}?next=${encodeURIComponent(next)}`;
}
