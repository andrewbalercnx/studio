import { expect, it } from 'vitest';
import { surface } from './surface';

it('limits the illustration theme to reviewed routes', () => {
  expect(surface('/child/oliver/create/123')).toBe('forest');
  expect(surface('/child/oliver/books')).toBe('library');
  expect(surface('/parent/children/oliver')).toBe('parent');
  for (const route of ['/parent/setup', '/parent/storybooks', '/parent/storybooks/oliver']) {
    expect(surface(route)).toBe('parent');
  }
  expect(surface('/parent/storybooks/oliver/edit')).toBeUndefined();
  expect(surface('/signup')).toBe('auth');
  expect(surface('/child/oliver/book/abc')).toBe('book');
  expect(surface('/child/oliver/create-book/123')).toBe('book');
  for (const path of [
    '/share/123',
    '/parent/plan',
    '/admin',
    '/child/oliver/create-book/123/edit',
    '/design-preview',
  ]) {
    expect(surface(path)).toBeUndefined();
  }
});
