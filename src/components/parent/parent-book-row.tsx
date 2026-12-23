'use client';

/**
 * One Book in a parent's words (`ParentHomeBook`, decided on the server): its cover, title, child
 * and state, and the one button its state calls for. Used by the home's newest Books and the Books
 * tab's shelves.
 */
import Link from 'next/link';
import { BookOpen } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { ParentHomeBook } from '@/lib/api';

export const BOOK_ACTION: Record<ParentHomeBook['action'], { label: string; href: (book: ParentHomeBook) => string }> = {
  read: { label: 'Open', href: (b) => `/parent/books/${b.id}` },
  fix_pictures: { label: 'Draw again', href: (b) => `/parent/books/${b.id}` },
  check: { label: 'Read and check', href: (b) => `/parent/books/${b.id}` },
  print: { label: 'Print', href: (b) => `/books/${b.id}/order` },
  order_details: { label: 'Order', href: (b) => (b.orderId ? `/orders/${encodeURIComponent(b.orderId)}` : '/parent/orders') },
};

export function ParentBookRow({ book }: { book: ParentHomeBook }) {
  const action = BOOK_ACTION[book.action];
  return (
    <div className="flex items-center gap-3 p-3" data-testid="parent-book-row">
      <Link href={`/parent/books/${book.id}`} className="shrink-0" aria-label={`Open ${book.title ?? 'the book'}`}>
        {book.coverUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- Storage download URLs
          <img src={book.coverUrl} alt="" className="h-16 w-12 rounded object-cover shadow-sm" />
        ) : (
          <span className="flex h-16 w-12 items-center justify-center rounded bg-sun-tint">
            <BookOpen className="h-5 w-5 text-muted-foreground" />
          </span>
        )}
      </Link>
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{book.title ?? 'Untitled book'}</p>
        <p className="text-sm text-muted-foreground">
          {book.childName ? `${book.childName} · ` : ''}
          {book.statusText}
        </p>
      </div>
      <Button asChild size="sm" variant={book.action === 'print' || book.action === 'check' ? 'default' : 'outline'}>
        <Link href={action.href(book)}>{action.label}</Link>
      </Button>
    </div>
  );
}
