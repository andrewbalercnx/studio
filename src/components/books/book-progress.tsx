'use client';

/**
 * Progress of a Book while the server makes it ("5 pictures done, 7 to go"), with the story to
 * read meanwhile in the child app. Everything shown comes from
 * the Book and Manuscript documents the job runner writes (status, art rollup);
 * the page only watches, so closing it changes nothing.
 */
import { useContext } from 'react';
import { ArtTile, Illustrated } from '@/components/phase0/theme';
import Link from 'next/link';
import { BookOpen, LoaderCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { bookProgress, type BookCastSheetDoc, type BookPageDoc, type ManuscriptDoc } from '@/lib/books/types';

const STAGE_COPY = {
  writing: { emoji: '✏️', label: 'Writing the pages…', aria: 'pencil' },
  characters: { emoji: '🧑‍🎨', label: 'Drawing the characters…', aria: 'artist' },
  pages: { emoji: '🎨', label: 'Drawing the pictures…', aria: 'paint brush' },
} as const;

export function BookProgress({
  manuscript,
  pages,
  castSheets,
  storyHref,
}: {
  manuscript: ManuscriptDoc | null;
  pages: BookPageDoc[];
  castSheets: BookCastSheetDoc[];
  /** Something to do while waiting: read the story the Book is made from. */
  storyHref?: string;
}) {
  const illustrated = useContext(Illustrated);
  const progress = bookProgress({ manuscriptStatus: manuscript?.status, pages, castSheets });
  const copy = STAGE_COPY[progress.stage];
  const count =
    progress.stage === 'characters' && progress.total
      ? `${progress.done} of ${progress.total} characters ready`
      : progress.stage === 'pages' && progress.total
        ? `${progress.done} ${progress.done === 1 ? 'picture' : 'pictures'} done, ${progress.total - progress.done!} to go`
        : null;

  return (
    <div className="flex flex-col items-center gap-6 px-4 py-10 text-center" data-testid="book-progress">
      {illustrated ? (
        <ArtTile className="progress-illustration" name={progress.stage === 'writing' ? 'paper' : progress.stage === 'characters' ? 'owl' : 'book'} />
      ) : <div className="text-6xl animate-bounce"  role="img" aria-label={copy.aria}>
        {copy.emoji}
      </div>}
      <div className="space-y-2" role="status" aria-atomic="true">
        <h1 className="text-2xl font-bold text-ink">{copy.label}</h1>
        {count && <p className="text-sun-text" data-testid="book-progress-count">{count}</p>}
      </div>
      <div className="w-full max-w-sm space-y-2">
        <Progress value={progress.percent} className="h-3" />
        <p className="text-sm text-muted-foreground flex items-center justify-center gap-2">
          <LoaderCircle className="h-4 w-4 animate-spin" />
          Your book keeps getting made even if you close this page.
        </p>
      </div>
      {storyHref && (
        <Button asChild size="lg" className="h-14 rounded-2xl bg-sky text-ink hover:bg-sky-edge" data-testid="book-wait-read-story">
          <Link href={storyHref}>
            <BookOpen className="mr-2 h-5 w-5" />
            Read your story while you wait
          </Link>
        </Button>
      )}
    </div>
  );
}

export function BookFailed({ manuscriptFailed }: { manuscriptFailed: boolean }) {
  return (
    <div className="flex flex-col items-center gap-4 px-4 py-10 text-center" data-testid="book-failed">
      <span className="text-6xl" role="img" aria-label="sad book">📕</span>
      <h1 className="text-2xl font-bold text-ink">This book got a bit stuck</h1>
      <p className="text-sun-text max-w-sm">
        {manuscriptFailed
          ? "We couldn't write the pages for this book, so it didn't use up one of your books. Ask a grown-up to try making it again."
          : "We couldn't draw the pictures for this book. Ask a grown-up to help."}
      </p>
    </div>
  );
}
