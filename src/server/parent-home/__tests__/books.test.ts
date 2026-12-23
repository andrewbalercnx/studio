import { describe, expect, it } from 'vitest';
import type { ParentHomeBook } from '@storypic/shared-types';
import { bookView } from '../home';
import { shelfOf, shelve } from '../books';
import type { BookListItem } from '../../books/read';

const item = (id: string, status: BookListItem['status'], over: Partial<BookListItem> = {}): BookListItem => ({
  id,
  storyId: 'st_1',
  childId: 'c1',
  styleId: 'watercolour',
  status,
  title: `Book ${id}`,
  coverUrl: null,
  art: { total: 12, done: 12, failed: 0 },
  isReady: ['ready', 'partial', 'locked'].includes(status),
  checked: false,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: null,
  ...over,
});

const view = (book: BookListItem, order: { id: string; status: string } | null = null): ParentHomeBook => bookView(book, 'Emma', order);

describe('the Books tab shelves', () => {
  it('puts a Book still being drawn on Making', () => {
    expect(shelfOf(view(item('a', 'illustrating', { art: { total: 12, done: 5, failed: 0 } })))).toBe('making');
  });

  it('puts a finished, unchecked Book on To check', () => {
    expect(shelfOf(view(item('a', 'ready')))).toBe('toCheck');
  });

  it('puts a Book with pictures to draw again on To check, even when checked', () => {
    expect(shelfOf(view(item('a', 'partial', { checked: true, art: { total: 12, done: 11, failed: 1 } })))).toBe('toCheck');
  });

  it('puts a Book that could not be made on To check', () => {
    expect(shelfOf(view(item('a', 'failed', { isReady: false })))).toBe('toCheck');
  });

  it('puts checked and printing Books on Ready', () => {
    expect(shelfOf(view(item('a', 'ready', { checked: true })))).toBe('ready');
    expect(shelfOf(view(item('b', 'locked', { checked: true }), { id: 'o1', status: 'in_production' }))).toBe('ready');
  });

  it('counts each shelf and keeps the order it was given', () => {
    const shelves = shelve([view(item('a', 'ready')), view(item('b', 'illustrating')), view(item('c', 'ready')), view(item('d', 'ready', { checked: true }))]);
    expect(shelves.counts).toEqual({ toCheck: 2, making: 1, ready: 1 });
    expect(shelves.toCheck.map((b) => b.id)).toEqual(['a', 'c']);
  });

  it('carries the cover picture onto the card', () => {
    expect(view(item('a', 'ready', { coverUrl: 'https://x/cover.png' })).coverUrl).toBe('https://x/cover.png');
  });
});
