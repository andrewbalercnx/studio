'use client';

/**
 * The Books tab: every Book of the family on three shelves (To check, Making, Ready), decided and
 * counted on the server (`GET /api/parent/books`). Each child's own shelves are a tap away.
 */
import Link from 'next/link';
import { BookOpen, Plus } from 'lucide-react';
import { useParentGuard } from '@/hooks/use-parent-guard';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { BookShelves } from '@/components/parent/book-shelves';
import { plural, useLibrarySummary } from '@/hooks/use-library-summary';
import { useChildren } from '@/lib/people/use-people';

export default function ParentBooksPage() {
  const { isParentGuardValidated } = useParentGuard();
  const { summary, forChild } = useLibrarySummary();
  const { items: children } = useChildren();

  if (!isParentGuardValidated) return null;

  return (
    <div className="container mx-auto max-w-3xl space-y-6 p-4 sm:p-6">
      <div className="space-y-3">
        <h1 className="text-3xl font-bold">Books</h1>
        {children.length > 1 && (
          <div className="flex flex-wrap gap-2" data-testid="books-by-child">
            {children.map((child) => (
              <Link key={child.id} href={`/parent/storybooks/${child.id}`} className="rounded-full border px-3 py-1 text-sm hover:bg-muted">
                {child.displayName}
                {summary ? ` · ${plural(forChild(child.id).books, 'book', 'books')}` : ''} →
              </Link>
            ))}
          </div>
        )}
      </div>
      <BookShelves
        emptyAll={
          <Card>
            <CardContent className="flex flex-col items-center gap-4 py-12 text-center">
              <BookOpen className="h-12 w-12 text-muted-foreground" />
              <p className="max-w-md text-muted-foreground">
                {children.length === 0
                  ? 'Books live here once a child has made a story and turned it into a book. First, add your child.'
                  : 'No books yet. Hand over to a child to make a story, then turn it into a book.'}
              </p>
              {children.length === 0 && (
                <Button asChild>
                  <Link href="/parent/setup">
                    <Plus className="mr-2 h-4 w-4" />
                    Add a child
                  </Link>
                </Button>
              )}
            </CardContent>
          </Card>
        }
      />
    </div>
  );
}
