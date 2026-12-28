'use client';

/**
 * The child's two choices once a story is finished (ADR-0011): what kind of
 * book (the Form) and how it looks (the Style). Choosing a Style creates the
 * Book with `POST /api/books`; length and density default from the Form on
 * the server. Tapping a look only picks it: the Book (which spends one from
 * the plan) is made by the large "Make my book!" button, so nothing is spent
 * by a stray tap. Used by the kids PWA and the web child shell.
 */
import { ArtTile, Illustrated } from '@/components/phase0/theme';
import { BookStage } from '@/components/phase0/book-stage';
import { useContext, useRef, useState } from 'react';
import Image from 'next/image';
import { ArrowLeft, Book, Check, Home, LoaderCircle, Palette, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useCreateBook } from '@/hooks/use-books';
import { track, ANALYTICS_EVENTS } from '@/lib/analytics';
import { cn } from '@/lib/utils';
import { PrivatePicture } from '@/components/private-picture';
import { kidSafeMessage, StoryPicApiError, type BookStyleChoice } from '@/lib/api';
import { AskGrownUp } from '@/components/asks/ask-grown-up';
import { useBookCatalog, type FormOption } from './use-book-catalog';

export type BookChooserProps = {
  storyId: string;
  /** The child the Book is for: the server offers only Styles that suit their age, and the family's own. */
  childId: string | null;
  /** Called once the Book exists; the caller navigates to its progress view. */
  onCreated: (bookId: string) => void;
  /** Leave the chooser from the first step. */
  onExit: () => void;
};

export function BookChooser(props: BookChooserProps) {
  return <BookStage><Chooser {...props} /></BookStage>;
}

function Chooser({ storyId, childId, onCreated, onExit }: BookChooserProps) {
  const illustrated = useContext(Illustrated);
  const { forms, styles, familyCount, loading, error } = useBookCatalog(childId);
  const { createBook, pending } = useCreateBook();
  const [form, setForm] = useState<FormOption | null>(null);
  const [chosenStyleId, setChosenStyleId] = useState<string | null>(null);
  const [outOfBooks, setOutOfBooks] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  const familyStyles = styles.slice(0, familyCount);
  const curatedStyles = styles.slice(familyCount);

  const chosenStyle = styles.find((style) => style.id === chosenStyleId) ?? null;

  const creating = useRef(false);
  const makeBook = async () => {
    if (!form || !chosenStyle || pending || creating.current) return;
    creating.current = true;
    setFailed(null);
    try {
      const result = await createBook({ storyId, formId: form.id, styleId: chosenStyle.id });
      // Funnel: Book creation started (ids only, no PII).
      track(ANALYTICS_EVENTS.storybookGenerationStarted, { bookId: result.bookId, outputTypeId: form.id, styleId: chosenStyle.id });
      onCreated(result.bookId);
    } catch (err) {
      creating.current = false;
      console.error('[BookChooser] Could not create the book', err);
      if (err instanceof StoryPicApiError && err.code === 'ENTITLEMENT_LIMIT') {
        setOutOfBooks(err.message);
        return;
      }
      setFailed(kidSafeMessage(err));
    }
  };

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <LoaderCircle className="h-12 w-12 animate-spin text-primary" />
      </div>
    );
  }

  if (outOfBooks) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center gap-4 p-4 text-center">
        <span className="text-5xl" role="img" aria-label="books">📚</span>
        <h2 className="text-xl font-bold text-ink">No books left for now</h2>
        <p className="text-ink">{outOfBooks}</p>
        <div className="w-full max-w-xs space-y-2">
          {childId && <AskGrownUp childId={childId} kind="books" />}
          <Button variant="ghost" className="w-full" onClick={() => setOutOfBooks(null)}>
            Back
          </Button>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center gap-4 p-4 text-center">
        <span className="text-5xl" role="img" aria-label="books">📚</span>
        <p className="text-ink">{error} Let&apos;s try again!</p>
        <div className="flex gap-3">
          <Button className="bg-primary hover:bg-amber-edge text-primary-foreground" onClick={() => window.location.reload()}>
            Try Again
          </Button>
          <Button variant="outline" onClick={onExit}>
            <Home className="mr-2 h-4 w-4" /> Go home
          </Button>
        </div>
      </div>
    );
  }

  if (!form) {
    return (
      <div className="flex flex-col">
        <header className="px-4 py-4 flex items-center gap-2">
          <Button variant="ghost" size="icon" className="text-sun-text" aria-label="Back" onClick={onExit}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div className="flex-1 text-center">
            <p className="text-sm text-sun-text">Step 1 of 2</p>
          </div>
          <div className="w-10" />
        </header>
        <main className="flex-1 px-4 pb-8">
          <div className="max-w-md mx-auto space-y-6">
            <div className="text-center space-y-2">
              <Book className="h-12 w-12 mx-auto text-sun-text" />
              <h1 className="text-2xl font-bold text-ink">Choose Your Book Type</h1>
              <p className="text-sun-text">How would you like your story to look?</p>
            </div>
            <div className="space-y-3">
              {forms.map((option, i) => (
                <button key={option.id} onClick={() => setForm(option)} className="w-full text-left">
                  <Card className="border-2 transition-all hover:shadow-lg border-sun-line hover:border-sun-edge bg-white">
                    <CardContent className={illustrated ? 'format-row' : 'p-5'}>
                      {illustrated && <ArtTile name={(['book', 'books', 'paper'] as const)[i % 3]} />}
                      <div>
                      <h3 className="text-lg font-bold text-ink">{option.childFacingLabel || option.name}</h3>
                      {option.shortDescription && <p className="text-sm text-muted-foreground mt-1">{option.shortDescription}</p>}
                      {illustrated && !!option.layoutHints?.pageCount && <p>{option.layoutHints.pageCount} pages</p>}
                      </div>
                    </CardContent>
                  </Card>
                </button>
              ))}
            </div>
            {forms.length === 0 && (
              <Card className="border-dashed">
                <CardContent className="py-8 text-center">
                  <p className="text-muted-foreground">No book types available right now.</p>
                </CardContent>
              </Card>
            )}
          </div>
        </main>
      </div>
    );
  }

  const renderStyle = (style: BookStyleChoice) => {
    const chosen = chosenStyleId === style.id;
    return (
      <button
        key={style.id}
        type="button"
        data-testid="book-style"
        aria-pressed={chosen}
        onClick={() => setChosenStyleId(style.id)}
        disabled={pending}
        className={cn(
          'relative flex flex-col items-center gap-2 transition-all hover:scale-105 active:scale-95',
          pending && !chosen && 'opacity-50'
        )}
      >
        <div
          className={cn(
            'relative w-28 h-28 rounded-full overflow-hidden border-4 transition-all shadow-lg',
            chosen ? 'border-sun-edge ring-4 ring-sun-edge' : 'border-sun-line hover:border-sun-edge'
          )}
        >
          {style.sampleImageUrl && style.samplePrivate ? (
            <PrivatePicture path={style.sampleImageUrl} alt={style.title} />
          ) : style.sampleImageUrl ? (
            <Image src={style.sampleImageUrl} alt={style.title || 'Art style'} fill className="object-cover" />
          ) : (
            <div className="w-full h-full bg-sun-tint flex items-center justify-center">
              <span className="text-3xl">🎨</span>
            </div>
          )}
          {chosen && (
            <div className="absolute inset-0 bg-primary/30 flex items-center justify-center">
              {pending ? (
                <LoaderCircle className="h-10 w-10 animate-spin text-white drop-shadow-lg" />
              ) : (
                <div className="w-12 h-12 rounded-full bg-primary flex items-center justify-center">
                  <Check className="h-8 w-8 text-ink" />
                </div>
              )}
            </div>
          )}
        </div>
        <p className="text-sm font-semibold text-ink text-center">{style.title}</p>
      </button>
    );
  };

  return (
    <div className="flex flex-col">
      <header className="px-4 py-4 flex items-center gap-2">
        <Button
          variant="ghost"
          size="icon"
          className="text-sun-text"
          aria-label="Back"
          disabled={pending}
          onClick={() => {
            setForm(null);
            setChosenStyleId(null);
            setFailed(null);
          }}
        >
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <div className="flex-1 text-center">
          <p className="text-sm text-sun-text">Step 2 of 2</p>
        </div>
        <div className="w-10" />
      </header>
      <main className="flex-1 px-4 pb-8">
        <div className="max-w-lg mx-auto space-y-6">
          <div className="text-center space-y-2">
            <Palette className="h-12 w-12 mx-auto text-sun-text" />
            <h1 className="text-2xl font-bold text-ink">Pick Your Art Style</h1>
            {illustrated && <p data-testid="chosen-form">{form.childFacingLabel || form.name}</p>}
            <p className="text-sun-text">Tap the look you like best, then make your book!</p>
          </div>
          {familyStyles.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-center text-lg font-bold text-ink">Made by your family</h2>
              <div className="grid grid-cols-2 gap-4">{familyStyles.map(renderStyle)}</div>
            </section>
          )}
          {curatedStyles.length > 0 && (
            <section className="space-y-3">
              {familyStyles.length > 0 && <h2 className="text-center text-lg font-bold text-ink">More art styles</h2>}
              <div className="grid grid-cols-2 gap-4">{curatedStyles.map(renderStyle)}</div>
            </section>
          )}
          {styles.length === 0 && (
            <Card className="border-dashed">
              <CardContent className="py-8 text-center">
                <p className="text-muted-foreground">No art styles available right now.</p>
              </CardContent>
            </Card>
          )}
        </div>
      </main>
      {chosenStyle && (
        <footer className="sticky bottom-0 bg-cream/95 px-4 pb-6 pt-3 backdrop-blur">
          <div className="mx-auto max-w-lg space-y-3">
            {illustrated && <p role="status" className="text-center font-bold">{form.childFacingLabel || form.name} · {chosenStyle.title}</p>}
            {failed && (
              <div className="space-y-2 text-center" role="alert">
                <p className="text-ink" data-testid="book-make-error">{failed}</p>
                <Button variant="outline" onClick={onExit}>
                  <Home className="mr-2 h-4 w-4" /> Go home
                </Button>
              </div>
            )}
            <Button
              type="button"
              data-testid="book-make"
              disabled={pending}
              onClick={makeBook}
              className="h-16 w-full rounded-2xl bg-go text-xl font-bold text-white shadow-[0_6px_0_hsl(var(--go-edge))] hover:bg-go active:translate-y-1 active:shadow-[0_2px_0_hsl(var(--go-edge))]"
            >
              {pending ? <LoaderCircle className="mr-2 h-6 w-6 animate-spin" /> : <Sparkles className="mr-2 h-6 w-6" />}
              Make my book!
            </Button>
          </div>
        </footer>
      )}
    </div>
  );
}
