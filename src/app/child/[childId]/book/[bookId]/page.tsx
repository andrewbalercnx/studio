'use client';

import { use, useCallback } from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { BookStage } from '@/components/phase0/book-stage';
import { BookView } from '@/components/books';
import { useAppContext } from '@/hooks/use-app-context';
import { api } from '@/lib/api';

/**
 * The child app: one Book. The server's progress while it is being made, then the reader once it
 * is ready (or partial), with Read to me as the child left it. While the Book is made the child can
 * read the story. No grown-up controls here (no "Draw again"); a parent redraws, checks and prints
 * from the parent pages.
 */
export default function ChildBookPage({ params }: { params: Promise<{ childId: string; bookId: string }> }) {
  const { childId, bookId } = use(params);
  const { activeChildProfile } = useAppContext();
  // The child's Read to me choice lives on the child profile, changed through the route.
  const keepReadToMe = useCallback(
    (on: boolean) => {
      api.people.update('child', childId, { autoReadAloud: on }).catch((err) => console.warn('[ChildBook] Failed to keep Read to me:', err));
    },
    [childId]
  );
  return (
    <BookStage>
    <div className="min-h-screen flex flex-col">
      <header className="px-4 py-4 flex items-center gap-2">
        <Button asChild variant="ghost" size="icon" className="text-sun-text">
          <Link href={`/child/${childId}/books`} aria-label="Back to My Books">
            <ArrowLeft className="h-5 w-5" />
          </Link>
        </Button>
      </header>
      <main className="flex-1">
        <BookView
          bookId={bookId}
          child={{
            readToMe: activeChildProfile?.autoReadAloud === true,
            onReadToMeChange: keepReadToMe,
            storyHref: (storyId) => `/child/${childId}/story/${storyId}/read`,
          }}
        />
      </main>
    </div>
    </BookStage>
  );
}
