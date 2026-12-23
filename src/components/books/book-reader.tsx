'use client';

/**
 * A Book from the server pipeline in the one reader (`PageReader`): the cover, then one story page
 * at a time with its picture (`books/{id}/pages`), its words and narration (`manuscripts/{id}/pages`),
 * then "The end!". A partial Book is readable; a page whose picture failed shows a placeholder and,
 * for a parent, a retry button. A parent may also change a page's words.
 */
import { useMemo, useState, type ReactNode } from 'react';
import { ImageOff, LoaderCircle, Pencil, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { PageReader, type ReaderPage } from '@/components/reader/page-reader';
import { pageArtState, type BookPageDoc, type ManuscriptPageDoc } from '@/lib/books/types';
import { cssAspectRatio } from '@/lib/books/format';

export type BookReaderProps = {
  title: string;
  pages: BookPageDoc[];
  words: ManuscriptPageDoc[];
  /** Parent only: draw a failed page again. Omitted for children. */
  onRetryPage?: (pageNumber: number) => Promise<void>;
  /**
   * Parent only: change a story page's words (the Book page number and the new words). The page's
   * narration is read again. Omitted for children and shared links.
   */
  onSaveWords?: (pageNumber: number, text: string) => Promise<void>;
  /** True while the Book is locked (no retries, no word changes). */
  locked?: boolean;
  /** Read to me starts on (the child's `autoReadAloud`); the reader keeps the choice from then on. */
  readToMe?: boolean;
  /** Remember the reader's Read to me choice. */
  onReadToMeChange?: (on: boolean) => void;
  /** Shown under "The end!". */
  endActions?: ReactNode;
};

export function BookReader({ title, pages, words, onRetryPage, onSaveWords, locked, readToMe: startReading = false, onReadToMeChange, endActions }: BookReaderProps) {
  const [readToMe, setReadToMe] = useState(startReading);
  const [retrying, setRetrying] = useState<number | null>(null);
  const [editing, setEditing] = useState<{ pageNumber: number; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const wordsByPage = useMemo(() => new Map(words.map((w) => [w.pageNumber, w])), [words]);
  // On screen: the covers and the story pages (the title and end pages are for print).
  const shown = useMemo(() => pages.filter((p) => p.kind === 'cover' || p.kind === 'story' || p.kind === 'back'), [pages]);
  const storyCount = shown.filter((p) => p.kind === 'story').length;

  const retry = async (pageNumber: number) => {
    if (!onRetryPage) return;
    setRetrying(pageNumber);
    try {
      await onRetryPage(pageNumber);
    } finally {
      setRetrying(null);
    }
  };

  const readerPages: ReaderPage[] = shown.map((page) => {
    const art = pageArtState(page);
    const isCover = page.kind === 'cover' || page.kind === 'back';
    const pageWords = page.manuscriptPage ? wordsByPage.get(page.manuscriptPage) : undefined;
    return {
      key: String(page.pageNumber),
      text: isCover ? null : pageWords?.text ?? '',
      audioUrl: isCover ? null : pageWords?.narrationUrl ?? null,
      label: page.kind === 'back' ? 'Back cover' : isCover ? 'Cover' : `Page ${page.manuscriptPage} of ${storyCount}`,
      picture: (
        <div className="relative w-full overflow-hidden rounded-2xl border-4 border-sun-line bg-sun-tint shadow-lg" style={{ aspectRatio: cssAspectRatio() }}>
          {art === 'done' ? (
            // eslint-disable-next-line @next/next/no-img-element -- art URLs are Storage download URLs (or TEST_MODE data URLs)
            <img src={page.artUrl!} alt={isCover ? title : `Picture for page ${page.manuscriptPage}`} className="h-full w-full object-cover" />
          ) : art === 'failed' ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center">
              <ImageOff className="h-12 w-12 text-primary" />
              <p className="text-ink">This picture didn&apos;t come out.</p>
              {onRetryPage && !locked && (
                <Button onClick={() => retry(page.pageNumber)} disabled={retrying !== null} variant="outline">
                  {retrying === page.pageNumber ? <LoaderCircle className="mr-2 h-4 w-4 animate-spin" /> : <RotateCcw className="mr-2 h-4 w-4" />}
                  Draw this picture again
                </Button>
              )}
            </div>
          ) : (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-sun-text">
              <LoaderCircle className="h-10 w-10 animate-spin" />
              <p>Drawing this picture…</p>
            </div>
          )}
          {isCover && (
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-4">
              <h1 className="text-center text-2xl font-bold text-white drop-shadow sm:text-3xl">{title}</h1>
            </div>
          )}
        </div>
      ),
    };
  });

  if (readerPages.length === 0) {
    return (
      <div className="flex items-center justify-center py-16">
        <LoaderCircle className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  const saveWords = async () => {
    if (!onSaveWords || !editing) return;
    setSaving(true);
    setSaveError(null);
    try {
      await onSaveWords(editing.pageNumber, editing.text);
      setEditing(null);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Those words could not be saved.');
    } finally {
      setSaving(false);
    }
  };

  const pageExtra = (reader: ReaderPage, index: number) => {
    const page = shown[index];
    if (!page || reader.text === null || !onSaveWords || locked) return null;
    const pageWords = page.manuscriptPage ? wordsByPage.get(page.manuscriptPage) : undefined;
    if (!pageWords) return null;
    if (editing?.pageNumber === page.pageNumber) {
      return (
        <div className="flex w-full flex-col gap-2" data-testid="book-words-editor">
          <Textarea
            value={editing.text}
            onChange={(e) => setEditing({ pageNumber: page.pageNumber, text: e.target.value })}
            rows={5}
            className="text-lg"
            aria-label={`Words for page ${page.manuscriptPage}`}
            data-testid="book-words-input"
          />
          <p className="text-sm text-muted-foreground">Saving reads this page aloud again with the new words.</p>
          {saveError && <p className="text-sm text-destructive">{saveError}</p>}
          <div className="flex gap-2">
            <Button onClick={saveWords} disabled={saving || editing.text.trim() === ''} data-testid="book-words-save">
              {saving && <LoaderCircle className="mr-2 h-4 w-4 animate-spin" />}
              Save
            </Button>
            <Button variant="outline" onClick={() => setEditing(null)} disabled={saving}>
              Cancel
            </Button>
          </div>
        </div>
      );
    }
    return (
      <Button variant="outline" size="sm" className="self-end" onClick={() => { setSaveError(null); setEditing({ pageNumber: page.pageNumber, text: pageWords.text }); }} data-testid="book-words-edit">
        <Pencil className="mr-2 h-4 w-4" />
        Change the words
      </Button>
    );
  };

  return (
    <div className="w-full" data-testid="book-reader">
      <PageReader
        pages={readerPages}
        readToMe={readToMe}
        onReadToMeChange={(on) => {
          setReadToMe(on);
          onReadToMeChange?.(on);
        }}
        pageExtra={pageExtra}
        editing={editing !== null}
        endActions={endActions}
        textTestId="book-page-text"
      />
    </div>
  );
}
