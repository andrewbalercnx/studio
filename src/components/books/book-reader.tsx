'use client';

/**
 * Reader for a Book from the server pipeline: the cover, then one story page
 * at a time with its picture (`books/{id}/pages`), its words and narration
 * (`manuscripts/{id}/pages`). A partial Book is readable; a page whose picture
 * failed shows a placeholder and, for a parent, a retry button.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, ImageOff, LoaderCircle, Pencil, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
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
};

export function BookReader({ title, pages, words, onRetryPage, onSaveWords, locked }: BookReaderProps) {
  const [index, setIndex] = useState(0);
  const [retrying, setRetrying] = useState<number | null>(null);
  const [draft, setDraft] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const wordsByPage = useMemo(() => new Map(words.map((w) => [w.pageNumber, w])), [words]);
  // On screen: the covers and the story pages (the title and end pages are for print).
  const shown = useMemo(() => pages.filter((p) => p.kind === 'cover' || p.kind === 'story' || p.kind === 'back'), [pages]);
  const storyCount = useMemo(() => shown.filter((p) => p.kind === 'story').length, [shown]);
  const page = shown[Math.min(index, Math.max(shown.length - 1, 0))];
  const pageWords = page?.manuscriptPage ? wordsByPage.get(page.manuscriptPage) : undefined;

  // Stop narration when the page changes or the reader closes; an unsaved word change is dropped.
  useEffect(() => {
    setDraft(null);
    setSaveError(null);
    return () => {
      audioRef.current?.pause();
      audioRef.current = null;
      setPlaying(false);
    };
  }, [index]);

  if (!page) {
    return (
      <div className="flex items-center justify-center py-16">
        <LoaderCircle className="h-8 w-8 animate-spin text-amber-500" />
      </div>
    );
  }

  const art = pageArtState(page);
  const isCover = page.kind === 'cover' || page.kind === 'back';

  const toggleNarration = () => {
    if (!pageWords?.narrationUrl) return;
    if (playing) {
      audioRef.current?.pause();
      setPlaying(false);
      return;
    }
    const audio = new Audio(pageWords.narrationUrl);
    audio.onended = () => setPlaying(false);
    audio.onerror = () => setPlaying(false);
    audioRef.current = audio;
    audio.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
  };

  const retry = async () => {
    if (!onRetryPage) return;
    setRetrying(page.pageNumber);
    try {
      await onRetryPage(page.pageNumber);
    } finally {
      setRetrying(null);
    }
  };

  const saveWords = async () => {
    if (!onSaveWords || draft === null) return;
    setSaving(true);
    setSaveError(null);
    try {
      await onSaveWords(page.pageNumber, draft);
      setDraft(null);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Those words could not be saved.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col items-center gap-4 w-full max-w-2xl mx-auto px-4 pb-8" data-testid="book-reader">
      <div className="relative w-full rounded-2xl overflow-hidden bg-amber-50 border-4 border-amber-200 shadow-lg" style={{ aspectRatio: cssAspectRatio() }}>
        {art === 'done' ? (
          // eslint-disable-next-line @next/next/no-img-element -- art URLs are Storage download URLs (or TEST_MODE data URLs)
          <img src={page.artUrl!} alt={isCover ? title : `Picture for page ${page.manuscriptPage}`} className="h-full w-full object-cover" />
        ) : art === 'failed' ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center">
            <ImageOff className="h-12 w-12 text-amber-400" />
            <p className="text-amber-800">This picture didn&apos;t come out.</p>
            {onRetryPage && !locked && (
              <Button onClick={retry} disabled={retrying !== null} variant="outline">
                {retrying === page.pageNumber ? (
                  <LoaderCircle className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <RotateCcw className="mr-2 h-4 w-4" />
                )}
                Draw this picture again
              </Button>
            )}
          </div>
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-amber-700">
            <LoaderCircle className="h-10 w-10 animate-spin" />
            <p>Drawing this picture…</p>
          </div>
        )}
        {isCover && (
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-4">
            <h1 className="text-2xl sm:text-3xl font-bold text-white text-center drop-shadow">{title}</h1>
          </div>
        )}
      </div>

      {!isCover && draft !== null && (
        <div className="w-full flex flex-col gap-2" data-testid="book-words-editor">
          <Textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            rows={5}
            className="text-lg"
            aria-label={`Words for page ${page.manuscriptPage}`}
            data-testid="book-words-input"
          />
          <p className="text-sm text-muted-foreground">Saving reads this page aloud again with the new words.</p>
          {saveError && <p className="text-sm text-destructive">{saveError}</p>}
          <div className="flex gap-2">
            <Button onClick={saveWords} disabled={saving || draft.trim() === ''} data-testid="book-words-save">
              {saving && <LoaderCircle className="mr-2 h-4 w-4 animate-spin" />}
              Save
            </Button>
            <Button variant="outline" onClick={() => setDraft(null)} disabled={saving}>
              Cancel
            </Button>
          </div>
        </div>
      )}

      {!isCover && draft === null && (
        <div className="w-full flex items-start gap-3">
          <p className="flex-1 text-lg sm:text-xl leading-relaxed text-gray-900" data-testid="book-page-text">
            {pageWords?.text ?? ''}
          </p>
          {onSaveWords && !locked && pageWords && (
            <Button
              variant="outline"
              size="icon"
              onClick={() => setDraft(pageWords.text)}
              aria-label="Change the words"
              data-testid="book-words-edit"
            >
              <Pencil className="h-5 w-5" />
            </Button>
          )}
          {pageWords?.narrationUrl && (
            <Button
              variant="outline"
              size="icon"
              onClick={toggleNarration}
              aria-label={playing ? 'Stop reading aloud' : 'Read this page aloud'}
            >
              {playing ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
            </Button>
          )}
        </div>
      )}

      <div className="flex w-full items-center justify-between">
        <Button
          variant="outline"
          onClick={() => setIndex((i) => Math.max(0, i - 1))}
          disabled={index === 0}
          aria-label="Previous page"
        >
          <ChevronLeft className="h-5 w-5" />
        </Button>
        <span className="text-sm text-amber-800">
          {page.kind === 'back' ? 'Back cover' : isCover ? 'Cover' : `Page ${page.manuscriptPage} of ${storyCount}`}
        </span>
        <Button
          variant="outline"
          onClick={() => setIndex((i) => Math.min(shown.length - 1, i + 1))}
          disabled={index >= shown.length - 1}
          aria-label="Next page"
        >
          <ChevronRight className="h-5 w-5" />
        </Button>
      </div>
    </div>
  );
}
