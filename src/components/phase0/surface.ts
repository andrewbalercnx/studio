export function surface(path: string) {
  if (/^\/child\/[^/]+\/(?:create-book|book)\/[^/]+$/.test(path)) return 'book';
  if (path === '/') return 'welcome';
  if (path === '/signup' || path === '/login') return 'auth';
  if (path === '/parent/setup' || /^\/parent\/storybooks(?:\/[^/]+)?$/.test(path)) return 'parent';
  if (/^\/parent(\/children\/[^/]+)?$/.test(path)) return 'parent';
  if (/^\/child(\/[^/]+)?$/.test(path)) return 'meadow';
  if (/^\/child\/[^/]+\/(books|stories)$/.test(path)) return 'library';
  if (/^\/child\/[^/]+\/create(\/[^/]+)?$/.test(path)) return 'forest';
}
