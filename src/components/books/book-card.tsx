'use client';

/**
 * A Book in a list ("My Books", a parent's book list): cover picture, title
 * and status, all from `GET /api/books`. Readable Books (`ready`, `partial`, `locked`) open
 * the reader; a Book being made shows its progress.
 */
import { useState } from 'react';
import Link from 'next/link';
import { LoaderCircle } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import type { BookListItem } from '@/lib/api';

function statusLine(book: BookListItem): { text: string; tone: string; spinning?: boolean } {
  switch (book.status) {
    case 'ready':
    case 'locked':
      return { text: 'Ready to read', tone: 'text-leaf-text' };
    case 'partial':
      return { text: 'Ready to read (a few pictures missing)', tone: 'text-leaf-text' };
    case 'failed':
      return { text: 'Got stuck', tone: 'text-destructive' };
    default: {
      const art = book.art;
      const progress = art.total > 0 ? ` ${art.done}/${art.total}` : '';
      return { text: `Being made…${progress}`, tone: 'text-sun-text', spinning: true };
    }
  }
}

export function BookCard({ book, href, number }: { number?: number; book: BookListItem; href: string }) {
  const title = book.title || 'My Book';
  const [failed, setFailed] = useState<string>();
  const status = statusLine(book);

  return (
    <Link href={href} className="block" data-testid="book-card" data-book-status={book.status}>
      <Card className="overflow-hidden hover:shadow-lg transition-shadow">
        <div className="aspect-[4/5] relative bg-muted">
          {book.coverUrl && book.coverUrl !== failed ? (
            // eslint-disable-next-line @next/next/no-img-element -- Storage download URL (or TEST_MODE data URL)
            <img loading="lazy" onError={() => setFailed(book.coverUrl ?? undefined)} src={book.coverUrl} alt={title} className="absolute inset-0 h-full w-full object-cover" />
          ) : (
            <div className="absolute inset-0 flex items-center justify-center bg-muted">
              <span className="text-5xl">📚</span>
            </div>
          )}
        </div>
        <CardContent className="p-3">
          {number && <small>Book {number}</small>}
          <h3 className="font-semibold text-ink text-sm line-clamp-2 mb-1">{title}</h3>
          <div className={`flex items-center gap-1 text-xs ${status.tone}`}>
            {status.spinning ? <LoaderCircle className="h-3 w-3 animate-spin" /> : <span>{book.isReady ? '📖' : '⚠️'}</span>}
            <span>{status.text}</span>
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}
