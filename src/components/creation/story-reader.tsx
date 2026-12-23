'use client';

/**
 * Read a finished Story in the one reader (`PageReader`): a title page, then one page at a time as
 * the server splits it (`StoryView.pages`, one paragraph a page, names resolved), then "The end!"
 * with the Story's Books and "make a book". Read to me uses the browser's voice and turns the pages.
 */
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, ChevronRight, LoaderCircle, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useStoryView } from '@/hooks/use-stories';
import { useBooks } from '@/hooks/use-books';
import { PageReader, type ReaderPage } from '@/components/reader/page-reader';

export type StoryReaderProps = {
  storyId: string;
  /** The child whose story this should be (a story of another child reads as "not found"). */
  childId: string;
  /** Read to me starts on (the child's `autoReadAloud`). */
  autoReadAloud?: boolean;
  /** Remember the child's read-aloud preference. */
  onAutoReadChange?: (enabled: boolean) => void;
  backHref: string;
  bookHref: (bookId: string) => string;
  createBookHref: string;
  /** Continue a Story that is not finished yet. */
  playHref: string;
};

export function StoryReader({ storyId, childId, autoReadAloud, onAutoReadChange, backHref, bookHref, createBookHref, playHref }: StoryReaderProps) {
  const { story, loading, error, reload } = useStoryView(storyId);
  const { books } = useBooks({ storyId });
  const [readToMe, setReadToMe] = useState<boolean | null>(null);
  const reading = readToMe ?? autoReadAloud === true;

  const title = story?.title || 'Your Story';
  const pages = useMemo<ReaderPage[]>(() => {
    if (!story) return [];
    const cover: ReaderPage = {
      key: 'title',
      text: null,
      label: 'Cover',
      picture: (
        <div className="flex w-full flex-col items-center gap-4 rounded-2xl border-4 border-sun-line bg-sun-tint px-6 py-12 text-center shadow-lg">
          <h1 className="font-kid text-3xl font-bold text-ink">{title}</h1>
          <div className="flex -space-x-3">
            {story.cast.slice(0, 4).map((member) => (
              <Avatar key={member.castId} className="h-14 w-14 border-4 border-white">
                {member.avatarUrl ? <AvatarImage src={member.avatarUrl} alt={member.displayName} /> : null}
                <AvatarFallback className="bg-sun text-ink">{member.displayName.charAt(0)}</AvatarFallback>
              </Avatar>
            ))}
          </div>
        </div>
      ),
    };
    return [cover, ...story.pages.map((text, i) => ({ key: String(i + 1), text, label: `Page ${i + 1} of ${story.pages.length}` }))];
  }, [story, title]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <LoaderCircle className="h-12 w-12 animate-spin text-primary" />
      </div>
    );
  }

  if (error || !story || story.childId !== childId) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-4 gap-4 text-center">
        <div className="text-5xl">📖</div>
        <h2 className="text-xl font-semibold text-ink">{error ? 'Your story is hiding!' : 'Story not found'}</h2>
        <p className="text-sun-text">{error ? "We couldn't fetch your story right now." : "We couldn't find this story."}</p>
        <div className="flex gap-3">
          {!!error && (
            <Button className="bg-primary hover:bg-amber-edge text-primary-foreground" onClick={reload}>
              Try Again
            </Button>
          )}
          <Button asChild variant="outline">
            <Link href={backHref}>
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back to Stories
            </Link>
          </Button>
        </div>
      </div>
    );
  }

  if (story.status !== 'complete' || story.pages.length === 0) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-4 gap-4 text-center">
        <div className="text-5xl">✏️</div>
        <h2 className="text-xl font-semibold text-ink">This story isn&apos;t finished yet</h2>
        <div className="flex gap-3">
          <Button asChild className="bg-primary hover:bg-amber-edge text-primary-foreground">
            <Link href={playHref}>Keep going</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href={backHref}>Back to Stories</Link>
          </Button>
        </div>
      </div>
    );
  }

  const endActions = (
    <div className="flex w-full max-w-sm flex-col gap-3">
      {books.map((book) => (
        <Link key={book.id} href={bookHref(book.id)} className="flex items-center gap-3 rounded-2xl bg-leaf p-3 shadow-md transition-colors hover:bg-leaf-edge">
          <span className="flex h-14 w-14 items-center justify-center rounded-lg bg-white/30 text-2xl">📚</span>
          <span className="flex-1 truncate text-left font-semibold text-ink">
            {book.isReady ? 'Read the picture book' : book.status === 'failed' ? 'Book got stuck' : 'Book being made…'}
          </span>
          <ChevronRight className="h-6 w-6 flex-shrink-0 text-ink/80" />
        </Link>
      ))}
      <Link href={createBookHref} className="flex items-center justify-center gap-2 rounded-2xl border-2 border-sun-edge bg-white p-4 shadow-md transition-colors hover:bg-sun-tint">
        <Sparkles className="h-5 w-5 text-primary" />
        <span className="text-lg font-semibold text-sun-text">{books.length > 0 ? 'Make another book' : 'Make a picture book'}</span>
      </Link>
    </div>
  );

  return (
    <div className="min-h-screen flex flex-col bg-cream">
      <header className="px-4 py-3">
        <Button asChild variant="ghost" size="icon" className="text-sun-text">
          <Link href={backHref} aria-label="Back to Stories">
            <ArrowLeft className="h-5 w-5" />
          </Link>
        </Button>
      </header>
      <main className="flex-1 py-2">
        <PageReader
          pages={pages}
          readToMe={reading}
          onReadToMeChange={(on) => {
            setReadToMe(on);
            onAutoReadChange?.(on);
          }}
          endActions={endActions}
          textTestId="story-text"
        />
      </main>
    </div>
  );
}
