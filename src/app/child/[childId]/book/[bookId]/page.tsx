'use client';

import { use } from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { BookView } from '@/components/books';

/**
 * The child app: one Book. The server's progress while it is being made, then the reader once it
 * is ready (or partial). No grown-up controls here; a parent redraws, checks and prints from the
 * parent pages.
 */
export default function ChildBookPage({ params }: { params: Promise<{ childId: string; bookId: string }> }) {
  const { childId, bookId } = use(params);
  return (
    <div className="min-h-screen flex flex-col bg-cream">
      <header className="px-4 py-4 flex items-center gap-2">
        <Button asChild variant="ghost" size="icon" className="text-sun-text">
          <Link href={`/child/${childId}/books`} aria-label="Back to My Books">
            <ArrowLeft className="h-5 w-5" />
          </Link>
        </Button>
      </header>
      <main className="flex-1">
        <BookView bookId={bookId} />
      </main>
    </div>
  );
}
