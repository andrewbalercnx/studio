'use client';
import { StoryStage, StillStory } from '@/components/phase0/story-stage';
import { useCompanions } from '@/components/phase0/use-companions';
import { StoryEnding, celebrationSeen } from '@/components/phase0/story-ending';
import { Companions, Illustrated, ThemePending } from '@/components/phase0/theme';

/**
 * The play view for every creation mode (slice 5.4), shared by the kids PWA
 * and the web child shell. It renders the latest turn as the server wrote it
 * (prompt with names, options, what input it expects) and sends the child's
 * answer to `POST /api/stories/{id}/turns`. The Story and its turns are read
 * with live, read-only listeners; nothing is written from the browser.
 *
 *   expects choice    option buttons (Free Play and Guided also take typed ideas);
 *                     a pick plays the choice animation (the other options and
 *                     the prompt leave, the pick celebrates) while it is sent
 *   expects text      a text box
 *   expects castPick  pick who comes along (the mode's suggestions preselected)
 *
 * A prompt whose turn created characters (`introducedCast`) first introduces
 * each one ("Meet Pip!": name, avatar, description), so the child knows who
 * the story is about to name.
 *
 * Then `finishing` (title and synopsis on the server) → `complete`, when the
 * caller moves on to "make a book".
 */
import { useContext, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import Link from 'next/link';
import { ArrowLeft, Check, LoaderCircle, Music, Send, VolumeX, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useSendTurn, useStoryDoc, useStoryTurns } from '@/hooks/use-stories';
import { useChoiceAnimation } from '@/hooks/use-choice-animation';
import { acceptsText, currentPrompt, type TurnDoc } from '@/lib/stories/types';
import { track, ANALYTICS_EVENTS } from '@/lib/analytics';
import { cn } from '@/lib/utils';
import { ChildAvatarAnimation } from '@/components/child/child-avatar-animation';
import { CharacterIntroduction } from './character-introduction';
import { PictureTurn } from './picture-turn';
import { KeepFriend } from './keep-friend';
import { AskGrownUp } from '@/components/asks/ask-grown-up';
import type { StoryNewFriend } from '@storypic/shared-types';
import { api, kidSafeMessage, StoryPicApiError, type ChildInput } from '@/lib/api';
import { useBackgroundMusic } from '@/hooks/use-background-music';

/** Modes whose engine also takes a typed idea where it offers choices. */
const FINISH_NUDGE_MS = 45_000;
const EMOJIS = ['🌟', '🦄', '🏰', '🎭', '✨', '🐉', '🚀', '🌈'];

export type StoryPlayProps = {
  storyId: string;
  child?: { id?: string; displayName?: string | null; likeness?: { avatar: string | null } | null } | null;
  /** Where "back" and "home" lead (the story stays and can be continued from the story list). */
  homeHref: string;
  /** Called once when the Story is `complete`; the caller opens the Form + Style chooser. */
  onComplete: (storyId: string) => void;
};

function Centered({ children }: { children: React.ReactNode }) {
  return <div className="min-h-screen flex flex-col items-center justify-center p-4 gap-6 text-center">{children}</div>;
}

/** What shows while the storyteller works: the child's waiting animation (chosen on the server) and their avatar. */
type ThinkingChild = { avatar: string | null; animation: string | null } | null;

function Thinking({ title, detail, writing, child, companions }: { companions?: string[]; title: string; detail: string; writing?: boolean; child?: ThinkingChild }) {
  const still = useContext(StillStory);
  return (
    <Centered>
      {child?.animation || child?.avatar ? (
        <Companions urls={companions ?? []}>
          <ChildAvatarAnimation avatarAnimationUrl={still ? null : child.animation} avatarUrl={child.avatar} size="lg" />
        </Companions>
      ) : writing ? (
        <div className="w-24 h-24 rounded-full bg-sun flex items-center justify-center animate-pulse">
          <span className="text-5xl" role="img" aria-label="writing">
            📝
          </span>
        </div>
      ) : (
        <LoaderCircle className="h-16 w-16 text-primary animate-spin" />
      )}
      <div className="space-y-2" role="status" data-testid="story-thinking">
        <p className="text-xl text-ink font-medium">{title}</p>
        <p className="text-sun-text">{detail}</p>
      </div>
    </Centered>
  );
}

export function StoryPlay({ storyId, child, homeHref, onComplete }: StoryPlayProps) {
  const { data: story, loading: storyLoading, error: storyError } = useStoryDoc(storyId);
  const { turns, loading: turnsLoading } = useStoryTurns(storyId);
  const { send, pending } = useSendTurn(storyId);
  /** `ask`: the plan ran out mid-story, so the child asks a grown-up instead of trying again. */
  const [error, setError] = useState<{ message: string; retry: (() => void) | null; ask?: boolean } | null>(null);
  const [lastInput, setLastInput] = useState<{ promptIndex: number; input: ChildInput } | null>(null);
  const [confirmStop, setConfirmStop] = useState(false);
  const [retryingFinish, setRetryingFinish] = useState(false);
  // The prompt this tab last answered: until the listener shows a newer one, keep waiting
  // (an old prompt's buttons must never answer the next question).
  const [answeredIndex, setAnsweredIndex] = useState(-1);
  // Characters the child has already met on this screen (each is introduced once).
  const illustrated = useContext(Illustrated);
  const [met, setMet] = useState<ReadonlySet<string>>(() => new Set());
  const themePending = useContext(ThemePending);
  const [flagTimedOut, setFlagTimedOut] = useState(false);
  const [celebrate, setCelebrate] = useState(false);
  const handedOff = useRef(false);
  const completedRef = useRef(false);
  // At the end: the characters this story made that the child is asked to keep (from the server).
  const [newFriends, setNewFriends] = useState<StoryNewFriend[] | null>(null);
  // The prompt on screen while the choice animation plays (it stays up even once the answer is sent).
  const [animatingTurn, setAnimatingTurn] = useState<TurnDoc | null>(null);
  const choiceAnimation = useChoiceAnimation(illustrated);
  const [title, setTitle] = useState<string | null>(null);

  const latestPrompt = useMemo(() => currentPrompt(turns), [turns]);
  const prompt = latestPrompt && latestPrompt.index > answeredIndex ? latestPrompt : null;
  const status = story?.status;
  const portraits = useCompanions(
    illustrated && story && !story.hiddenAt && (status === 'creating' || status === 'finishing' || status === 'complete') && !turnsLoading ? story : null,
    turns, met, status === 'creating' ? animatingTurn?.index ?? latestPrompt?.index ?? answeredIndex : Infinity,
  );
  const toMeet = prompt?.introducedCast?.find((id) => !met.has(id)) ?? null;

  const marker = JSON.stringify(['storypic-ending', story?.ownerUid, story?.childId, storyId]);
  const friendsAnswered = useCallback(() => {
    if (handedOff.current) return;
    handedOff.current = true;
    onComplete(storyId);
  }, [onComplete, storyId]);

  // A stalled feature-flag request must not block the standard book handoff.
  useEffect(() => {
    if (status !== 'complete' || !themePending) return;
    const timeout = setTimeout(() => setFlagTimedOut(true), 2000);
    return () => clearTimeout(timeout);
  }, [status, themePending]);

  useEffect(() => {
    if (status !== 'complete' || completedRef.current || (themePending && !flagTimedOut) || story?.hiddenAt) return;
    completedRef.current = true;
    track(ANALYTICS_EVENTS.storyCompleted, { sessionId: storyId, storyTypeId: story?.modeId, beats: story?.turnCount });
    setCelebrate(illustrated && !celebrationSeen(marker));
    api.stories.get(storyId)
      .then(({ story: view }) => {
        setTitle(view.title);
        return view.newFriends ?? [];
      })
      .catch(() => [] as StoryNewFriend[])
      .then(setNewFriends);
  }, [status, storyId, story?.modeId, story?.turnCount, story?.hiddenAt, themePending, flagTimedOut, illustrated, marker]);

  useEffect(() => {
    if (status === 'complete' && !story?.hiddenAt && (!celebrate || !illustrated) && newFriends?.length === 0) friendsAnswered();
  }, [status, story?.hiddenAt, celebrate, illustrated, newFriends, friendsAnswered]);

  // Finishing normally takes seconds. If it is still going after a while, nudge the
  // server: it re-sends the finish job if that job never reached the queue.
  useEffect(() => {
    if (status !== 'finishing') return;
    const timer = setInterval(() => {
      api.stories.retryFinish(storyId).catch((err) => console.warn('[StoryPlay] Finish nudge failed', err));
    }, FINISH_NUDGE_MS);
    return () => clearInterval(timer);
  }, [status, storyId]);

  // Background music while the Story is being made (track and preference chosen on the server).
  const [musicUrl, setMusicUrl] = useState<string | null>(null);
  const [musicOn, setMusicOn] = useState(true);
  useEffect(() => {
    let cancelled = false;
    api.stories
      .music(storyId)
      .then((music) => {
        if (cancelled) return;
        setMusicUrl(music.audioUrl);
        setMusicOn(music.musicEnabled);
      })
      .catch((err) => console.warn('[StoryPlay] No background music', err));
    return () => {
      cancelled = true;
    };
  }, [storyId]);
  useBackgroundMusic({ audioUrl: musicUrl, playing: musicOn && status === 'creating' });
  const childId = story?.childId;
  // The waiting animation: the parent's pick, their own dance on a paid plan, or the default (decided on the server).
  const [waitingUrl, setWaitingUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!childId) return;
    let cancelled = false;
    api.people
      .waitingAnimations(childId)
      .then((w) => !cancelled && setWaitingUrl(w.playing?.url ?? null))
      .catch((err) => console.warn('[StoryPlay] No waiting animation', err));
    return () => {
      cancelled = true;
    };
  }, [childId]);
  const thinkingChild: ThinkingChild = { avatar: child?.likeness?.avatar ?? null, animation: waitingUrl };
  const toggleMusic = () => {
    const next = !musicOn;
    setMusicOn(next);
    if (childId) {
      api.people.update('child', childId, { musicEnabled: next }).catch((err) => console.warn('[StoryPlay] Failed to save music preference', err));
    }
  };
  const musicButton =
    musicUrl && status === 'creating' ? (
      <Button
        variant="outline"
        size="icon"
        className="fixed bottom-4 right-4 z-50 rounded-full bg-white/90 text-sun-text border-sun-line shadow"
        aria-label={musicOn ? 'Turn music off' : 'Turn music on'}
        aria-pressed={musicOn}
        data-testid="story-music-toggle"
        onClick={toggleMusic}
      >
        {musicOn ? <Music className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}
      </Button>
    ) : null;

  const submit = async (promptIndex: number, input: ChildInput) => {
    setError(null);
    setLastInput({ promptIndex, input });
    track(ANALYTICS_EVENTS.kidsAnswerSelected, { sessionId: storyId, stepIndex: promptIndex });
    try {
      const result = await send(promptIndex, input);
      if (result) setAnsweredIndex((current) => Math.max(current, promptIndex));
    } catch (err) {
      console.error('[StoryPlay] Turn failed', err);
      const code = err instanceof StoryPicApiError ? err.code : null;
      // A conflict means the listeners already show (or will show) the newest turn: no retry of the old answer.
      // At the safety cap or with the plan used up, trying again cannot help: the child goes home or asks.
      const noRetry = code === 'TURN_CONFLICT' || code === 'STORY_NOT_CREATING' || code === 'STORY_HIDDEN' || code === 'AI_SAFETY_CAP' || code === 'ENTITLEMENT_LIMIT';
      setError({ message: kidSafeMessage(err), retry: noRetry ? null : () => submit(promptIndex, input), ask: code === 'ENTITLEMENT_LIMIT' });
    }
  };

  // A picked option: send it and play the choice animation at the same time. The
  // "thinking" view (or the next prompt, if it is already back) shows once the animation is done.
  const submitChoice = async (turn: TurnDoc, optionId: string) => {
    setAnimatingTurn(turn);
    const animation = choiceAnimation.run((turn.options ?? []).map((o) => o.id), optionId);
    void submit(turn.index, { kind: 'choice', optionId });
    try {
      await animation;
    } finally {
      setAnimatingTurn(null);
    }
  };

  const render = (): React.ReactNode => {
    if (storyLoading || (turnsLoading && !story)) {
      return (
        <Centered>
          <LoaderCircle className="h-12 w-12 animate-spin text-primary" />
        </Centered>
      );
    }

    if (storyError || !story) {
      return (
        <Centered>
          <div className="text-5xl">📖</div>
          <h1 className="text-2xl font-bold text-ink">We couldn&apos;t find this story</h1>
          <Button asChild className="bg-primary hover:bg-amber-edge text-primary-foreground">
            <Link href={homeHref}>Go Back Home</Link>
          </Button>
        </Centered>
      );
    }

    if (status === 'finishing') {
      return <Thinking writing companions={portraits} child={thinkingChild} title="Adding the finishing touches!" detail="Your story is getting its title. Just a moment…" />;
    }

    if (status === 'complete' && !story.hiddenAt) {
      if (celebrate && illustrated) {
        return <StoryEnding title={title} story={story} met={met} hasNewFriends={!!newFriends?.length} turns={turns} marker={marker} name={child?.id === story.childId ? child?.displayName : null}
          avatar={child?.id === story.childId ? thinkingChild.avatar : null}
          animation={waitingUrl} portraits={portraits}
          onContinue={() => setCelebrate(false)} />;
      }
      if (newFriends?.length) return <KeepFriend friends={newFriends} onDone={friendsAnswered} />;
      return <Thinking child={thinkingChild} title="Your story is ready!" detail="Let's make it into a book…" />;
    }

    if (status === 'failed') {
      return (
        <Centered>
          <div className="text-5xl">🧙💤</div>
          <h1 className="text-2xl font-bold text-ink">Your story got a bit stuck</h1>
          <p className="text-sun-text max-w-sm">Don&apos;t worry — your story is safe. Let&apos;s try finishing it again!</p>
          <div className="flex gap-3">
            <Button
              className="bg-primary hover:bg-amber-edge text-primary-foreground"
              disabled={retryingFinish}
              onClick={async () => {
                setRetryingFinish(true);
                try {
                  await api.stories.retryFinish(storyId);
                } catch (err) {
                  console.error('[StoryPlay] Retry finish failed', err);
                  setError({ message: kidSafeMessage(err), retry: null });
                } finally {
                  setRetryingFinish(false);
                }
              }}
            >
              Try Again
            </Button>
            <Button asChild variant="outline">
              <Link href={homeHref}>Go Home</Link>
            </Button>
          </div>
          {error && <p className="text-sm text-sun-text">{error.message}</p>}
        </Centered>
      );
    }

    if (story?.hiddenAt) {
      return (
        <Centered>
          <div className="text-5xl">🌙</div>
          <h1 className="text-2xl font-bold text-ink">This story is put away</h1>
          <p className="text-ink/80">A grown-up can give it back to you.</p>
          <Button asChild className="bg-primary hover:bg-amber-edge text-primary-foreground">
            <Link href={homeHref}>Go Back Home</Link>
          </Button>
        </Centered>
      );
    }

    if (error) {
      return (
        <div className="min-h-screen flex items-center justify-center p-4">
          <Card className="w-full max-w-sm text-center border-2 border-sun-line">
            <CardHeader>
              <div className="text-5xl mb-2" role="img" aria-label="sleepy wizard">
                🧙💤
              </div>
              <CardTitle className="text-ink">{error.ask ? 'No stories left for now' : 'The storyteller needs a moment!'}</CardTitle>
              <CardDescription className="text-sun-text">{error.message}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {error.ask && <AskGrownUp childId={story.childId} kind="stories" />}
              {error.retry && (
                <Button className="w-full bg-primary hover:bg-amber-edge text-primary-foreground" disabled={pending} onClick={error.retry}>
                  Try Again
                </Button>
              )}
              {!error.ask && (
                <Button variant="ghost" className="w-full" onClick={() => setError(null)}>
                  {error.retry ? 'Back to the question' : 'Show me the question'}
                </Button>
              )}
              <Button asChild variant="outline" className="w-full" data-testid="story-error-home">
                <Link href={homeHref}>Go home</Link>
              </Button>
            </CardContent>
          </Card>
        </div>
      );
    }

    // Waiting for the reply: either this tab sent an answer, or the newest turn is the child's.
    if (!animatingTurn && (pending || !prompt)) {
      const answered = lastInput?.promptIndex;
      const answeredTurn = turns.find((t) => t.index === answered);
      const last = !!answeredTurn?.progress?.of && answeredTurn.progress.step >= answeredTurn.progress.of;
      return last ? (
        <Thinking writing companions={portraits} child={thinkingChild} title="The storyteller is writing your whole story!" detail="All your answers are turning into a real story. This is the big one — it can take a minute!" />
      ) : (
        <Thinking companions={portraits} child={thinkingChild} title={illustrated ? 'What happens next?' : 'The storyteller is thinking...'} detail={illustrated ? 'Your story is growing…' : 'Dreaming up what happens next — just a few seconds!'} />
      );
    }

    if (!animatingTurn && toMeet) {
      return <CharacterIntroduction spoken={illustrated && !!prompt?.narration} key={toMeet} characterId={toMeet} onContinue={() => setMet((current) => new Set(current).add(toMeet))} />;
    }

    const shown = (animatingTurn ?? prompt)!;
    // A choice between options is a picture turn: big cards a child who cannot read can play.
    const optionCount = shown.options?.length ?? 0;
    const pictureTurn = optionCount > 0 && (shown.expects ?? 'choice') === 'choice';

    return (
      <div className="min-h-screen flex flex-col">
        {choiceAnimation.keyframes && <style dangerouslySetInnerHTML={{ __html: choiceAnimation.keyframes }} />}
        <header className="px-4 py-4 flex items-center gap-3">
          <Button asChild variant="ghost" size="icon" className="text-sun-text">
            <Link href={homeHref} aria-label="Back">
              <ArrowLeft className="h-5 w-5" />
            </Link>
          </Button>
          <div className="flex-1 flex items-center justify-center gap-2">
            <Avatar className="h-8 w-8 border-2 border-sun-line">
              {child?.likeness?.avatar ? <AvatarImage src={child.likeness.avatar} alt={child.displayName ?? ''} /> : null}
              <AvatarFallback className="bg-sun text-ink text-sm font-bold">
                {child?.displayName?.charAt(0).toUpperCase() || '?'}
              </AvatarFallback>
            </Avatar>
            {illustrated && portraits.length > 0 && (
              <div className="sp-cast" aria-hidden="true">
                {portraits.map((url, i) => <img key={url + i} src={url} alt="" onError={e => { e.currentTarget.hidden = true; }} />)}
              </div>
            )}
            {shown.progress && (
              <p className="text-sm text-sun-text" data-testid="story-progress">
                {shown.progress.of ? `Step ${shown.progress.step} of ${shown.progress.of}` : `Step ${shown.progress.step}`}
              </p>
            )}
          </div>
          <Button variant="ghost" size="icon" className="text-sun-text" aria-label="Put this story away" onClick={() => setConfirmStop(true)}>
            <X className="h-5 w-5" />
          </Button>
        </header>

        <main className="flex-1 flex flex-col items-center justify-center px-4 pb-8">
          {pictureTurn ? (
            <div className="w-full max-w-5xl space-y-6">
              <PictureTurn
                key={shown.index}
                turn={shown}
                child={{ displayName: child?.displayName, avatar: child?.likeness?.avatar ?? null }}
                disabled={pending || choiceAnimation.running}
                onChoose={(optionId) => submitChoice(shown, optionId)}
                confirmed={choiceAnimation.confirmed}
                optionStyle={choiceAnimation.optionStyle}
                promptStyle={choiceAnimation.promptStyle}
              />
              {acceptsText(shown, story.modeId) && (
                <div className="mx-auto w-full max-w-md" style={choiceAnimation.promptStyle}>
                  <TurnInput
                    key={shown.index}
                    turn={shown}
                    heroId={story.childId}
                    textOnly
                    disabled={pending || choiceAnimation.running}
                    onSubmit={(input) => submit(shown.index, input)}
                  />
                </div>
              )}
            </div>
          ) : (
            <div className="w-full max-w-md space-y-6">
              <div className="text-center space-y-2" style={choiceAnimation.promptStyle}>
                <div className="text-5xl mb-4">{EMOJIS[Math.floor(shown.index / 2) % EMOJIS.length]}</div>
                <h1 className="text-2xl font-bold text-ink leading-tight whitespace-pre-line" data-testid="story-prompt">
                  {shown.promptDisplay}
                </h1>
              </div>
              <TurnInput key={shown.index} turn={shown} heroId={story.childId} disabled={pending} onSubmit={(input) => submit(shown.index, input)} />
            </div>
          )}
        </main>

        {shown.progress?.of ? (
          <footer className="px-4 py-4 flex justify-center gap-1.5">
            {[...Array(shown.progress.of)].map((_, i) => (
              <div key={i} className={cn('h-2 w-8 rounded-full transition-colors', i < shown.progress!.step ? 'bg-primary' : 'bg-sun')} />
            ))}
          </footer>
        ) : null}

        <AlertDialog open={confirmStop} onOpenChange={setConfirmStop}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Put this story away?</AlertDialogTitle>
              <AlertDialogDescription>
                It goes away from My Stories. A grown-up can give it back to you. To keep it for later instead, just go back.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Keep going</AlertDialogCancel>
              <AlertDialogAction
                onClick={async () => {
                  try {
                    await api.stories.hide(storyId);
                  } catch (err) {
                    console.error('[StoryPlay] Hide failed', err);
                  }
                }}
              >
                Put it away
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    );
  };

  return (
    <StoryStage turns={turns} through={animatingTurn?.index}>
      {render()}
      {musicButton}
    </StoryStage>
  );
}

/** What a child sends besides a picture choice: who comes along (castPick), or their own typed idea. */
function TurnInput({
  turn,
  heroId,
  disabled,
  onSubmit,
  textOnly = false,
}: {
  turn: TurnDoc;
  heroId: string;
  disabled: boolean;
  onSubmit: (input: ChildInput) => void;
  /** Only the "Something else?" box beside a picture turn. */
  textOnly?: boolean;
}) {
  const [text, setText] = useState('');
  const [picked, setPicked] = useState<Set<string>>(
    () => new Set([heroId, ...(turn.options ?? []).filter((o) => o.preselected).map((o) => o.id)])
  );
  const options = turn.options ?? [];
  const expects = turn.expects ?? (options.length > 0 ? 'choice' : 'text');

  const textBox = (placeholder: string) => (
    <form
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (text.trim()) onSubmit({ kind: 'text', text: text.trim() });
      }}
    >
      <Textarea
        value={text}
        onChange={(event) => setText(event.target.value)}
        placeholder={placeholder}
        maxLength={500}
        className="bg-white text-lg border-2 border-sun-line rounded-2xl"
        aria-label="Your idea"
      />
      <Button type="submit" disabled={disabled || !text.trim()} className="w-full bg-primary hover:bg-amber-edge text-primary-foreground">
        <Send className="h-4 w-4 mr-2" />
        Send my idea
      </Button>
    </form>
  );

  if (textOnly) return textBox('Something else? Type your own idea');

  if (expects === 'castPick') {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          {options.map((option) => {
            const isHero = option.id === heroId;
            const on = picked.has(option.id);
            return (
              <button
                key={option.id}
                type="button"
                data-testid="story-cast-option"
                aria-pressed={on}
                disabled={disabled || isHero}
                onClick={() =>
                  setPicked((current) => {
                    const next = new Set(current);
                    if (next.has(option.id)) next.delete(option.id);
                    else next.add(option.id);
                    return next;
                  })
                }
                className={cn(
                  'flex items-center gap-2 p-4 rounded-2xl border-2 text-left transition-all',
                  on ? 'border-sun-edge bg-sun-tint' : 'border-sun-line bg-white hover:border-sun-edge',
                  isHero && 'cursor-default'
                )}
              >
                <span
                  className={cn(
                    'flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full border-2',
                    on ? 'border-amber-edge bg-primary text-primary-foreground' : 'border-sun-line'
                  )}
                >
                  {on && <Check className="h-4 w-4" />}
                </span>
                <span className="text-ink font-medium">{option.display}</span>
              </button>
            );
          })}
        </div>
        <Button
          className="w-full bg-primary hover:bg-amber-edge text-primary-foreground text-lg py-6"
          disabled={disabled}
          onClick={() => onSubmit({ kind: 'castPick', castIds: [...picked] })}
        >
          Let&apos;s go!
        </Button>
      </div>
    );
  }

  return textBox('Type your idea here…');
}
