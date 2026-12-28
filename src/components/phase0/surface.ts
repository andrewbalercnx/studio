export function surface(path: string) {
  if (/^\/child\/[^/]+\/(?:create-book|book)\/[^/]+$/.test(path)) return 'book';
  if (/^\/(?:books\/[^/]+\/order|orders\/[^/]+)$/.test(path)) return 'parent';
  if (path === '/') return 'welcome';
  if (path === '/signup' || path === '/login') return 'auth';
  if (/^\/parent\/(?:books\/[^/]+(?:\/order)?|orders(?:\/[^/]+)?)$/.test(path)) return 'parent';
  if (path === '/parent/setup' || /^\/parent\/storybooks(?:\/[^/]+)?$/.test(path)) return 'parent';
  if (/^\/parent(\/children\/[^/]+)?$/.test(path)) return 'parent';
  if (/^\/child(\/[^/]+)?$/.test(path)) return 'meadow';
  if (/^\/child\/[^/]+\/(books|stories)$/.test(path)) return 'library';
  if (/^\/child\/[^/]+\/create(\/[^/]+)?$/.test(path)) return 'forest';
}
