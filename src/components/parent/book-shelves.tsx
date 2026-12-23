'use client';

/**
 * The Books tab's shelves from `GET /api/parent/books`: To check, Making, Ready, each with its count
 * from the server. While a Book is being made the shelves are asked for again every few seconds,
 * so it moves to To check on its own.
 */
import { useCallback, useEffect, useState } from 'react';
import { LoaderCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ParentBookRow } from '@/components/parent/parent-book-row';
import { api, type ParentBooks } from '@/lib/api';

const SHELVES: { key: keyof Omit<ParentBooks, 'counts'>; title: string; empty: string }[] = [
  { key: 'toCheck', title: 'To check', empty: 'Nothing to check. New books come here when their pictures are done.' },
  { key: 'making', title: 'Making', empty: 'No books being made right now.' },
  { key: 'ready', title: 'Ready', empty: 'Books you have checked come here, ready to share and print.' },
];

export const SHELF_POLL_MS = 8_000;

export function BookShelves({ childId, emptyAll }: { childId?: string | null; emptyAll: React.ReactNode }) {
  const [shelves, setShelves] = useState<ParentBooks | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setShelves(await api.parent.books(childId ?? null));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The books could not be loaded.');
    }
  }, [childId]);

  useEffect(() => {
    void load();
  }, [load]);

  const making = shelves?.counts.making ?? 0;
  useEffect(() => {
    if (making === 0) return;
    const timer = setInterval(() => void load(), SHELF_POLL_MS);
    return () => clearInterval(timer);
  }, [making, load]);

  if (error && !shelves) {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-destructive">{error}</p>
        <Button size="sm" variant="outline" onClick={() => void load()}>Try again</Button>
      </div>
    );
  }
  if (!shelves) {
    return (
      <div className="flex justify-center py-16">
        <LoaderCircle className="h-8 w-8 animate-spin text-link" />
      </div>
    );
  }
  if (shelves.counts.toCheck + shelves.counts.making + shelves.counts.ready === 0) return <>{emptyAll}</>;

  return (
    <div className="space-y-8" data-testid="book-shelves">
      {SHELVES.map(({ key, title, empty }) => (
        <section key={key} className="space-y-3" data-testid={`shelf-${key}`}>
          <h2 className="text-xl font-semibold">
            {title} <span className="text-muted-foreground" data-testid={`shelf-${key}-count`}>{shelves.counts[key]}</span>
          </h2>
          {shelves[key].length === 0 ? (
            <p className="text-sm text-muted-foreground">{empty}</p>
          ) : (
            <div className="divide-y rounded-lg border bg-paper">
              {shelves[key].map((book) => (
                <ParentBookRow key={book.id} book={book} />
              ))}
            </div>
          )}
        </section>
      ))}
    </div>
  );
}
