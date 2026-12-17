'use client';

/**
 * A shared Book (`/share/{shareId}`): read-only, for anyone the parent gave the link to, no sign-in.
 * The same reader the family uses, with pictures, words and narration, from `GET /api/shares/{id}`.
 * A turned-off or unknown link says so.
 */
import { use, useEffect, useState } from 'react';
import { BookOpen, LoaderCircle } from 'lucide-react';
import type { SharedBookView } from '@storypic/shared-types';
import { BookReader } from '@/components/books/book-reader';
import type { BookPageDoc, ManuscriptPageDoc } from '@/lib/books/types';
import { api } from '@/lib/api';

type State = { status: 'loading' } | { status: 'missing' } | { status: 'ready'; book: SharedBookView };

export default function SharedBookPage({ params }: { params: Promise<{ shareId: string }> }) {
  const { shareId } = use(params);
  const [state, setState] = useState<State>({ status: 'loading' });

  useEffect(() => {
    let cancelled = false;
    api.books
      .shared(shareId)
      .then((book) => !cancelled && setState({ status: 'ready', book }))
      .catch(() => !cancelled && setState({ status: 'missing' }));
    return () => {
      cancelled = true;
    };
  }, [shareId]);

  if (state.status === 'loading') {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <LoaderCircle className="h-10 w-10 animate-spin text-amber-500" />
      </div>
    );
  }
  if (state.status === 'missing') {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 p-6 text-center" data-testid="share-missing">
        <BookOpen className="h-12 w-12 text-amber-400" />
        <h1 className="text-2xl font-bold text-amber-900">This book isn&apos;t shared any more</h1>
        <p className="text-amber-800">Ask the family who sent it for a new link.</p>
      </div>
    );
  }

  const { book } = state;
  // The reader takes the Book's documents; a shared Book is finished, so each picture is there or missing.
  const pages: BookPageDoc[] = book.pages.map((p) => ({
    id: String(p.pageNumber),
    ownerUid: '',
    pageNumber: p.pageNumber,
    kind: p.kind,
    manuscriptPage: p.storyPage,
    artUrl: p.artUrl,
    artJob: p.artUrl ? null : { jobId: '', status: 'failed' },
  }));
  const words: ManuscriptPageDoc[] = book.pages
    .filter((p) => p.storyPage !== null)
    .map((p) => ({ id: String(p.storyPage), ownerUid: '', pageNumber: p.storyPage!, text: p.text ?? '', narrationUrl: p.narrationUrl }));

  return (
    <div className="min-h-screen bg-amber-50/40 py-6" data-testid="shared-book">
      <BookReader title={book.title} pages={pages} words={words} />
      <p className="text-center text-sm text-muted-foreground">Made with StoryPic</p>
    </div>
  );
}
