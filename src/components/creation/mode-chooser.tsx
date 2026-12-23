'use client';

/**
 * "How do you want to create your story?" — the one mode chooser for the kids
 * PWA and the web child shell (slice 5.4). The list comes from the server
 * (`GET /api/creation-modes`, kid-safe presentation); a tap starts the Story
 * with `POST /api/stories` (one idempotency key per child + mode, so a double
 * tap starts one Story) and hands the new Story's id to the caller.
 */
import { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, BookOpen, LoaderCircle, MessageCircle, Sparkles, Star, Users, Wand2, Compass } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { StoriesLeftBadge } from '@/components/entitlements/entitlement-summary';
import { AskGrownUp } from '@/components/asks/ask-grown-up';
import { OnboardingTipTrigger } from '@/components/onboarding/onboarding-tip-trigger';
import { useCreateStory, useCreationModes } from '@/hooks/use-stories';
import type { CreationModeView } from '@/lib/stories/types';
import { track, ANALYTICS_EVENTS } from '@/lib/analytics';
import { kidSafeMessage, StoryPicApiError } from '@/lib/api';

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  Wand2,
  wand: Wand2,
  MessageCircle,
  chat: MessageCircle,
  Sparkles,
  sparkles: Sparkles,
  BookOpen,
  book: BookOpen,
  Users,
  users: Users,
  Star,
  star: Star,
  Compass,
  compass: Compass,
};

function ModeIcon({ iconName, className }: { iconName: string | null; className?: string }) {
  const Icon = (iconName && ICON_MAP[iconName]) || Sparkles;
  return <Icon className={className} />;
}

// Mode cards take the palette's three tints in turn (Sun, Sky, Leaf). The mode's stored gradient
// (`mode.gradient`, Tailwind classes saved in Firestore) is no longer drawn: it came from the old
// rainbow palette, and classes that are not in the source are not generated anyway.
const CARD_TONES = [
  'bg-sun-tint border-sun-edge',
  'bg-sky-tint border-sky-edge',
  'bg-leaf-tint border-leaf-edge',
] as const;

function ModeCard({ mode, onClick, disabled, tone }: { mode: CreationModeView; onClick: () => void; disabled?: boolean; tone: number }) {
  const cardTone = CARD_TONES[tone % CARD_TONES.length];
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      data-testid="mode-card"
      data-mode-id={mode.modeId}
      className={`w-full text-left p-6 rounded-3xl ${cardTone} border-2 hover:shadow-xl active:scale-98 transition-all disabled:opacity-50 disabled:cursor-not-allowed`}
    >
      <div className="flex items-center gap-4">
        <div className="flex-shrink-0 w-16 h-16 rounded-2xl bg-primary flex items-center justify-center shadow-lg">
          <ModeIcon iconName={mode.icon} className="h-8 w-8 text-ink" />
        </div>
        <div className="flex-1">
          {mode.recommended && (
            <span className="inline-flex items-center gap-1 rounded-full bg-sun-tint border border-sun-line px-2.5 py-0.5 text-xs font-semibold text-ink mb-1">
              <Star className="h-3 w-3 fill-primary text-primary" />
              Recommended for first-timers
            </span>
          )}
          <h3 className="text-xl font-bold text-ink">{mode.name}</h3>
          <p className="text-muted-foreground text-sm mt-1">{mode.description}</p>
          {mode.guide?.about && <p className="text-ink text-sm mt-2">{mode.guide.about}</p>}
          {mode.guide?.howTo && (
            <p className="text-ink text-sm mt-1">
              <span aria-hidden="true">💡 </span>
              {mode.guide.howTo}
            </p>
          )}
        </div>
      </div>
    </button>
  );
}

export type ModeChooserProps = {
  childId: string;
  child?: { displayName?: string | null; likeness?: { avatar: string | null } | null } | null;
  /** Where the back arrow and "Go Back Home" lead. */
  homeHref: string;
  /** Called with the new (or repeated) Story's id; the caller opens the play view. */
  onCreated: (storyId: string) => void;
};

export function ModeChooser({ childId, child, homeHref, onCreated }: ModeChooserProps) {
  const { modes, loading, error: loadError, reload } = useCreationModes(childId);
  const { createStory, pending } = useCreateStory();
  const [chosen, setChosen] = useState<CreationModeView | null>(null);
  const [error, setError] = useState<{ message: string; outOfStories: boolean } | null>(null);

  const start = async (mode: CreationModeView) => {
    if (pending) return;
    setChosen(mode);
    setError(null);
    try {
      const result = await createStory({ childId, modeId: mode.modeId });
      // Funnel: story creation started (ids/enums only — no PII).
      if (result.created) track(ANALYTICS_EVENTS.storyStarted, { sessionId: result.storyId, storyTypeId: mode.modeId });
      onCreated(result.storyId);
    } catch (err) {
      console.error('[ModeChooser] Could not start the story', err);
      setError({
        message: kidSafeMessage(err),
        outOfStories: err instanceof StoryPicApiError && err.code === 'ENTITLEMENT_LIMIT',
      });
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-4 gap-4">
        <LoaderCircle className="h-12 w-12 animate-spin text-primary" />
        <p className="text-lg text-ink font-medium text-center">Loading...</p>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-4 gap-4 text-center">
        <div className="text-5xl">🧙💤</div>
        <h1 className="text-2xl font-bold text-ink">The story maker is waking up!</h1>
        <p className="text-sun-text">{kidSafeMessage(loadError)}</p>
        <div className="flex gap-3">
          <Button className="bg-primary hover:bg-amber-edge text-primary-foreground" onClick={reload}>
            Try Again
          </Button>
          <Button asChild variant="outline">
            <Link href={homeHref}>Go Back Home</Link>
          </Button>
        </div>
      </div>
    );
  }

  if (modes.length === 0) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-4 gap-4">
        <div className="text-5xl mb-4">😢</div>
        <h1 className="text-2xl font-bold text-ink text-center">No story adventures available right now</h1>
        <p className="text-sun-text text-center">Please ask a grown-up to check the settings.</p>
        <Button asChild className="mt-4">
          <Link href={homeHref}>Go Back Home</Link>
        </Button>
      </div>
    );
  }

  if (error && chosen) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <Card className="w-full max-w-sm text-center border-2 border-sun-line">
          <CardHeader>
            <div className="text-5xl mb-2" role="img" aria-label="sleepy wizard">
              {error.outOfStories ? '📚' : '🧙💤'}
            </div>
            <CardTitle className="text-ink">{error.outOfStories ? 'No stories left for now' : 'The wizard needs a moment!'}</CardTitle>
            <CardDescription className="text-sun-text">{error.message}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {error.outOfStories && <AskGrownUp childId={childId} kind="stories" />}
            {!error.outOfStories && (
              <Button className="w-full bg-primary hover:bg-amber-edge text-primary-foreground" disabled={pending} onClick={() => start(chosen)}>
                Try Again
              </Button>
            )}
            <Button
              variant="ghost"
              className="w-full"
              onClick={() => {
                setError(null);
                setChosen(null);
              }}
            >
              Pick another way
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (pending && chosen) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-4 gap-6">
        <div className="w-24 h-24 rounded-full bg-sun flex items-center justify-center animate-pulse">
          <ModeIcon iconName={chosen.icon} className="h-12 w-12 text-sun-text" />
        </div>
        <div className="text-center space-y-2">
          <p className="text-xl text-ink font-medium">{chosen.loadingMessage || 'Starting your adventure...'}</p>
          <p className="text-sun-text">Get ready for something amazing!</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col">
      {/* First-use tip (auto-shows once per account; no-op once seen). */}
      <OnboardingTipTrigger tipId="storyCreation" wizardId="tip-first-story" />
      <header className="px-4 py-4 flex items-center gap-3">
        <Button asChild variant="ghost" size="icon" className="text-sun-text">
          <Link href={homeHref} aria-label="Back">
            <ArrowLeft className="h-5 w-5" />
          </Link>
        </Button>
        <div className="flex-1 flex items-center justify-center">
          <Avatar className="h-8 w-8 border-2 border-sun-line">
            {child?.likeness?.avatar ? <AvatarImage src={child.likeness.avatar} alt={child.displayName ?? ''} /> : null}
            <AvatarFallback className="bg-sun text-ink text-sm font-bold">
              {child?.displayName?.charAt(0).toUpperCase() || '?'}
            </AvatarFallback>
          </Avatar>
        </div>
        <div className="w-10" />
      </header>
      <main className="flex-1 flex flex-col items-center justify-center px-4 pb-8">
        <div className="w-full max-w-md space-y-6">
          <div className="text-center space-y-2">
            <div className="text-5xl mb-4">✨</div>
            <h1 className="text-2xl font-bold text-ink leading-tight">How do you want to create your story?</h1>
            <p className="text-sun-text">Pick your favorite way to begin!</p>
            <div className="flex justify-center pt-1">
              <StoriesLeftBadge childId={childId} />
            </div>
          </div>
          <div className="space-y-4">
            {modes.map((mode, i) => (
              <ModeCard key={mode.modeId} mode={mode} tone={i} disabled={pending} onClick={() => start(mode)} />
            ))}
          </div>
        </div>
      </main>
    </div>
  );
}
