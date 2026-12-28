'use client';

/**
 * One Book, live: progress while the server makes it, then the reader.
 * Parent controls (change a page's words, retry a failed picture, "Looks good",
 * then the share link and printing) are shown only when `parent` is given;
 * each action asks for the parent PIN first through the caller's guard
 * (`useParentGuard` on the web). Share and Print open once the Book is checked.
 * There is no lock button: ordering locks the Book, and a cancelled order frees it.
 */
import { Illustrated } from '@/components/phase0/theme';
import { useContext, useEffect, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, Copy, Link2, Link2Off, LoaderCircle, Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useToast } from '@/hooks/use-toast';
import { useBook, useBookCastSheets, useBookPages, useManuscript, useManuscriptPages } from '@/hooks/use-books';
import { isReadableStatus } from '@/lib/books/types';
import { BookFailed, BookProgress } from './book-progress';
import { BookReader } from './book-reader';
import { PrintProof } from './print-proof';
import { PrintPreview } from './print-preview';
import { PrintPreviewButton } from './print-preview-button';
import { PrintTemplate } from './print-template';
import type { BookDoc } from '@/lib/books/types';
import { api } from '@/lib/api';

export type BookViewParentControls = {
  /** Returns true when the parent PIN guard is open; otherwise asks for the PIN and returns false. */
  requireGuard: () => boolean;
};

/**
 * Why the Book cannot be ordered yet, from the server's fields (null: it can). The order
 * route checks the same: finished pictures, a template, and its print pictures ready.
 */
function printBlocker(book: BookDoc): string | null {
  const locked = book.status === 'locked';
  if (book.status === 'partial' || (book.art?.failed ?? 0) > 0) return 'Draw the missing pictures again to print this book.';
  if (book.status === 'failed') return 'This book could not be finished, so it cannot be printed.';
  if (book.status !== 'ready' && !locked) return 'You can order a printed copy once the pictures are finished.';
  const print = book.print?.layoutId === book.layoutId ? book.print : null;
  if (!book.layoutId || !print) return 'Choose a size below to order a printed copy.';
  if (print.status === 'preparing') return `Preparing the pictures for print (${print.done} of ${print.total})…`;
  if (print.status !== 'ready') return 'Some pictures could not be prepared for print. Try again below.';
  return null;
}

/** The child app's extras: Read to me as the child left it, and the story to read while the Book is made. */
export type BookViewChildOptions = {
  readToMe?: boolean;
  onReadToMeChange?: (on: boolean) => void;
  /** Where the Story is read, for "Read your story while you wait". */
  storyHref?: (storyId: string) => string;
};

/**
 * The parent's three steps for a finished Book: check it, read it together, print it. Reading
 * together is a step to show, not a gate: printing waits only on "Looks good".
 */
function BookSteps({ checked, printed }: { checked: boolean; printed: boolean }) {
  const steps = [
    { label: 'Check it', done: checked, now: !checked },
    { label: 'Read it together', done: false, now: checked && !printed },
    { label: 'Print it', done: printed, now: false },
  ];
  return (
    <ol className="mx-auto flex max-w-2xl items-center gap-2 text-sm" data-testid="book-steps" aria-label="Steps for this book">
      {steps.map((step, i) => (
        <li key={step.label} className="flex flex-1 items-center gap-2" aria-current={step.now ? 'step' : undefined}>
          <span
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 font-semibold ${
              step.done ? 'border-leaf-edge bg-leaf text-ink' : step.now ? 'border-amber-edge bg-sun text-ink' : 'border-border text-muted-foreground'
            }`}
          >
            {step.done ? <CheckCircle2 className="h-4 w-4" aria-label="done" /> : i + 1}
          </span>
          <span className={step.done || step.now ? 'font-medium text-ink' : 'text-muted-foreground'}>{step.label}</span>
        </li>
      ))}
    </ol>
  );
}

export function BookView({ bookId, parent, admin = false, child }: { bookId: string; parent?: BookViewParentControls; admin?: boolean; child?: BookViewChildOptions }) {
  const illustrated = useContext(Illustrated);
  const { toast } = useToast();
  const { data: book, loading: bookLoading, error: bookError } = useBook(bookId);
  const { pages, error: pageError } = useBookPages(book ? bookId : null);
  const { castSheets } = useBookCastSheets(book && !isReadableStatus(book.status) ? bookId : null);
  const { data: manuscript } = useManuscript(book?.manuscriptId);
  const { pages: words } = useManuscriptPages(manuscript?.status === 'ready' ? manuscript.id : null);
  const [awaitingReveal, setAwaitingReveal] = useState<string | null>(null);
  const [failedCover, setFailedCover] = useState<string>();
  // Only reveal a newly finished book. Reopening a saved book goes straight to the reader.
  useEffect(() => {
    if (illustrated && child && book && !isReadableStatus(book.status) && book.status !== 'failed') {
      setAwaitingReveal(bookId);
    }
  }, [bookId, book?.status, illustrated, !!child]);
  const [busy, setBusy] = useState(false);

  if (bookLoading) {
    return (
      <div className="flex items-center justify-center py-24">
        <LoaderCircle className="h-12 w-12 animate-spin text-primary" />
      </div>
    );
  }

  if (illustrated && child && (bookError || pageError)) {
    return (
      <section data-testid="book-failed" className="text-center space-y-4">
        <h1>We lost our place</h1>
        <p>Check your connection and open this book again.</p>
        <Button onClick={() => window.location.reload()}>Try again</Button>
      </section>
    );
  }

  if (!book) {
    return (
      <div className="flex flex-col items-center gap-3 py-24 text-center">
        <span className="text-5xl" role="img" aria-label="books">📚</span>
        <p className="text-ink">We couldn&apos;t find this book.</p>
      </div>
    );
  }

  const title = manuscript?.title || 'My Book';
  const locked = book.status === 'locked';

  const run = async (action: () => Promise<unknown>, done: string) => {
    if (!parent || !parent.requireGuard()) return;
    setBusy(true);
    try {
      await action();
      toast({ title: done });
    } catch (err) {
      toast({
        title: 'That did not work',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'destructive',
      });
    } finally {
      setBusy(false);
    }
  };

  // Word changes report their own error in the reader, so they don't go through `run`'s toast.
  const saveWords = parent
    ? async (pageNumber: number, text: string) => {
        if (!parent.requireGuard()) throw new Error('Enter your PIN first, then save again.');
        await api.books.changeWords(bookId, pageNumber, text);
        toast({ title: 'Words saved', description: 'This page is being read aloud again.' });
      }
    : undefined;

  const finished = book.status === 'ready' || book.status === 'partial' || locked;
  const checked = Boolean(book.checkedAt);
  const shareUrl = book.share && typeof window !== 'undefined' ? `${window.location.origin}/share/${book.share.id}` : null;

  const copyLink = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      toast({ title: 'Link copied' });
    } catch {
      toast({ title: 'Copy the link from the box', variant: 'destructive' });
    }
  };

  const retryPage = parent
    ? async (pageNumber: number) => {
        await run(() => api.books.retryPage(bookId, pageNumber), 'Drawing that picture again');
      }
    : undefined;

  if (child && illustrated && awaitingReveal === bookId && isReadableStatus(book.status)) {
    const cover = pages.find(page => page.kind === 'cover')?.artUrl;
    return (
      <section data-testid="book-reveal">
        <p role="status">Your book is ready!</p>
        {cover && failedCover !== cover && (
          <img src={cover} alt="" onError={() => setFailedCover(cover)} />
        )}
        <h1>{title}</h1>
        <Button onClick={() => setAwaitingReveal(null)}>Open my book</Button>
      </section>
    );
  }

  let body: React.ReactNode;
  if (book.status === 'failed' && manuscript?.status === 'failed') {
    body = <BookFailed manuscriptFailed />;
  } else if (book.status === 'failed' && !parent) {
    body = <BookFailed manuscriptFailed={false} />;
  } else if (isReadableStatus(book.status) || (book.status === 'failed' && parent)) {
    body = <BookReader title={title} pages={pages} words={words} onRetryPage={retryPage} onSaveWords={saveWords} locked={locked} readToMe={child?.readToMe} onReadToMeChange={child?.onReadToMeChange} />;
  } else {
    body = <BookProgress manuscript={manuscript} pages={pages} castSheets={castSheets} storyHref={child?.storyHref?.(book.storyId)} />;
  }

  return (
    <div className="w-full space-y-4">
      {body}
      {parent && finished && <BookSteps checked={checked} printed={locked} />}
      {parent && finished && (
        <Card className="max-w-2xl mx-auto" data-testid="book-check-share">
          <CardContent className="flex flex-col gap-3 p-4">
            {!checked ? (
              <>
                <p className="font-medium" data-testid="book-ready-to-check">Ready to check</p>
                <p className="text-sm text-muted-foreground">
                  Read it through and change any words you want. When you&apos;re happy, you can share it and print it.
                </p>
                <div>
                  <Button disabled={busy} onClick={() => run(() => api.books.check(bookId), 'Book checked')} data-testid="book-looks-good">
                    <CheckCircle2 className="mr-2 h-4 w-4" />
                    Looks good
                  </Button>
                </div>
              </>
            ) : (
              <>
                <p className="flex items-center gap-2 font-medium" data-testid="book-checked">
                  <CheckCircle2 className="h-4 w-4 text-leaf-text" />
                  Checked
                </p>
                {shareUrl ? (
                  <div className="flex flex-col gap-2" data-testid="book-share-on">
                    <p className="text-sm text-muted-foreground">
                      Anyone with this link can read and listen to the book. They can&apos;t change anything.
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        readOnly
                        value={shareUrl}
                        onFocus={(e) => e.currentTarget.select()}
                        className="min-w-0 flex-1 rounded-md border px-3 py-2 text-sm"
                        aria-label="Share link"
                        data-testid="book-share-link"
                      />
                      <Button variant="outline" onClick={copyLink}>
                        <Copy className="mr-2 h-4 w-4" />
                        Copy
                      </Button>
                      <Button
                        variant="outline"
                        disabled={busy}
                        onClick={() => run(() => api.books.unshare(bookId), 'Link turned off')}
                        data-testid="book-share-off"
                      >
                        <Link2Off className="mr-2 h-4 w-4" />
                        Turn off link
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div>
                    <Button
                      variant="outline"
                      disabled={busy}
                      onClick={() => run(() => api.books.share(bookId), 'Share link made')}
                      data-testid="book-share"
                    >
                      <Link2 className="mr-2 h-4 w-4" />
                      Share with a link
                    </Button>
                  </div>
                )}
              </>
            )}
          </CardContent>
        </Card>
      )}
      {parent && finished && checked && (
        <Card className="max-w-2xl mx-auto" data-testid="book-print">
          <CardContent className="flex flex-wrap items-center gap-3 p-4">
            <p className="basis-full font-medium">Print this book</p>
            {printBlocker(book) === null ? (
              <>
                <PrintPreviewButton bookId={bookId} requireGuard={parent.requireGuard} />
                <Button asChild variant="default" data-testid="order-print">
                  <Link href={`/books/${encodeURIComponent(bookId)}/order`}>
                    <Printer className="mr-2 h-4 w-4" />
                    Order a printed copy
                  </Link>
                </Button>
              </>
            ) : (
              <span className="flex items-center gap-2 text-sm text-muted-foreground" data-testid="print-unavailable">
                <Printer className="h-4 w-4" />
                {printBlocker(book)}
              </span>
            )}
            <div className="basis-full border-t pt-3">
              <PrintTemplate
                bookId={bookId}
                layoutId={book.layoutId ?? null}
                status={book.status}
                print={book.print ?? null}
                requireGuard={parent.requireGuard}
                admin={admin}
              />
            </div>
          </CardContent>
        </Card>
      )}
      {parent && book.print && book.print.layoutId === book.layoutId && <PrintPreview pages={pages} print={book.print} />}
      {admin && isReadableStatus(book.status) && (
        <PrintProof bookId={bookId} canRender={(book.status === 'ready' || locked) && (book.art?.failed ?? 0) === 0} />
      )}
    </div>
  );
}
