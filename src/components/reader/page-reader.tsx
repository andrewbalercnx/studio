'use client';

/**
 * The one reader, for Books and Stories alike: a page at a time, with three big controls (Back,
 * Read to me, Next), a swipe or the arrow keys to turn, and "The end!" after the last page.
 *
 * Read to me is a mode, not a button per page: while it is on, each page is read aloud as it opens
 * (the page's narration when it has one, else the browser's voice) and the reader turns the page
 * when the reading ends. The caller keeps the child's choice (`children.autoReadAloud`).
 */
import { Illustrated } from '@/components/phase0/theme';
import { useContext, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export type ReaderPage = {
  key: string;
  /** The picture area (the caller draws it: a picture, a placeholder, a cover with its title). */
  picture?: ReactNode;
  /** The words on the page; null on a cover. */
  text: string | null;
  /** Recorded narration for the page; without it Read to me uses the browser's voice. */
  audioUrl?: string | null;
  /** What the page counter says, e.g. "Cover" or "Page 2 of 5". */
  label: string;
};

export type PageReaderProps = {
  pages: ReaderPage[];
  /** Read to me is on. */
  readToMe: boolean;
  onReadToMeChange: (on: boolean) => void;
  /** Under the words of a page (a parent's tools); turning pages stays available. */
  pageExtra?: (page: ReaderPage, index: number) => ReactNode;
  /** Shown under "The end!". */
  endActions?: ReactNode;
  /** Replaces the words of the current page (a parent editing them); turning by swipe pauses. */
  editing?: boolean;
  /** The words' test id (kept per reader so tests read the right one). */
  textTestId?: string;
};

/** Ms after a page's reading ends before the reader turns it. */
export const TURN_AFTER_READING_MS = 900;
const SWIPE_PX = 50;

export function PageReader({ pages, readToMe, onReadToMeChange, pageExtra, endActions, editing = false, textTestId = 'reader-page-text' }: PageReaderProps) {
  const [index, setIndex] = useState(0);
  const atEnd = index >= pages.length;
  const page = atEnd ? null : pages[index];
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const turnTimer = useRef<number | null>(null);
  const illustrated = useContext(Illustrated);
  const touchStart = useRef<{ x: number; y: number } | null>(null);

  const go = useCallback((to: number) => setIndex(Math.max(0, Math.min(pages.length, to))), [pages.length]);

  const stopReading = useCallback(() => {
    audioRef.current?.pause();
    audioRef.current = null;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel();
    if (turnTimer.current) window.clearTimeout(turnTimer.current);
    turnTimer.current = null;
  }, []);

  // Read to me: read the page as it opens, then turn it. Keyed on what is read, so a live update of
  // the page (a picture arriving) does not start the reading again.
  const pageKey = page?.key ?? null;
  const audioUrl = page?.audioUrl ?? null;
  const text = page?.text ?? null;
  useEffect(() => {
    stopReading();
    if (!readToMe || pageKey === null || editing) return;
    const turn = () => {
      turnTimer.current = window.setTimeout(() => setIndex((i) => i + 1), TURN_AFTER_READING_MS);
    };
    if (audioUrl) {
      const audio = new Audio(audioUrl);
      audio.onended = turn;
      audioRef.current = audio;
      audio.play().catch(() => onReadToMeChange(false)); // the browser refused to play: show the mode as off
    } else if (text && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 0.9;
      utterance.pitch = 1.1;
      utterance.onend = turn;
      window.speechSynthesis.speak(utterance);
    } else {
      turn(); // a cover: nothing to read, so on to the first page
    }
    return stopReading;
  }, [readToMe, pageKey, audioUrl, text, editing, stopReading, onReadToMeChange]);

  useEffect(() => stopReading, [stopReading]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (editing) return;
      if (e.key === 'ArrowRight') go(index + 1);
      if (e.key === 'ArrowLeft') go(index - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go, index, editing]);

  const onTouchStart = (e: React.TouchEvent) => {
    const point = e.touches[0];
    touchStart.current = point && (!illustrated || e.touches.length === 1) ? { x: point.clientX, y: point.clientY } : null;
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    const start = touchStart.current;
    touchStart.current = null;
    const end = e.changedTouches[0];
    if (editing || !start || !end || (illustrated && e.touches.length)) return;
    const dx = end.clientX - start.x;
    if (Math.abs(dx) > SWIPE_PX && (!illustrated || Math.abs(dx) > Math.abs(end.clientY - start.y))) go(index + (dx < 0 ? 1 : -1));
  };

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col items-center gap-4 px-4 pb-8" data-testid="page-reader" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
      {page ? (
        <>
          {page.picture}
          {page.text !== null && !editing && (
            <p className="w-full text-xl leading-relaxed text-ink sm:text-2xl" data-testid={textTestId}>
              {page.text}
            </p>
          )}
          {pageExtra?.(page, index)}
        </>
      ) : (
        <div className="flex flex-col items-center gap-4 py-12 text-center" data-testid="reader-end">
          <p className="font-kid text-5xl font-bold text-ink">The end!</p>
          <div className="flex flex-col items-center gap-3">
            <Button variant="outline" size="lg" onClick={() => go(0)}>
              <RotateCcw className="mr-2 h-5 w-5" />
              Read it again
            </Button>
            {endActions}
          </div>
        </div>
      )}

      <div className="grid w-full grid-cols-3 items-center gap-3">
        <Button variant="outline" className="h-16 rounded-2xl" onClick={() => go(index - 1)} disabled={index === 0} aria-label="Previous page">
          <ChevronLeft className="h-8 w-8" />
        </Button>
        <Button
          className={cn('h-16 rounded-2xl text-base font-bold', readToMe ? 'bg-go text-white hover:bg-go-edge' : 'bg-sun text-ink hover:bg-sun-edge')}
          onClick={() => onReadToMeChange(!readToMe)}
          aria-pressed={readToMe}
          data-testid="read-to-me"
        >
          {readToMe ? <VolumeX className="mr-2 h-6 w-6" /> : <Volume2 className="mr-2 h-6 w-6" />}
          {readToMe ? 'Stop' : 'Read to me'}
        </Button>
        <Button variant="outline" className="h-16 rounded-2xl" onClick={() => go(index + 1)} disabled={atEnd} aria-label="Next page">
          <ChevronRight className="h-8 w-8" />
        </Button>
      </div>
      <p className="text-sm text-ink" data-testid="reader-page-label">
        {page ? page.label : 'The end'}
      </p>
    </div>
  );
}
