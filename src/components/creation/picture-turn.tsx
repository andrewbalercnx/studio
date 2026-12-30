'use client';
import { ChoiceArt } from '@/components/phase0/theme';

/**
 * A story turn a child who cannot read can play (issue #181): the storyteller's question and three
 * picture cards, each in its own colour with its own shape (circle, triangle, star), so "the blue one"
 * works for a child who knows no letters.
 *
 * While the turn carries narration (the parent turned on spoken story choices; decided on the server):
 *   - the question is read aloud as the turn arrives, the word being read lit up;
 *   - tapping a card reads it aloud and lifts it, and the others dim;
 *   - tapping it again, or the big "This one!" under it, chooses it. Two taps, so nothing is
 *     chosen by accident.
 * Without narration a tap chooses, as for a child who reads.
 *
 * Pictures come from the server (`option.picture`): the cast member the choice names, else an icon.
 */
import { Illustrated } from '@/components/phase0/theme';
import { useContext, useEffect, useState, type CSSProperties } from 'react';
import { Check, Circle, Star, Triangle, Volume2, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import type { TurnDoc, TurnOption } from '@/lib/stories/types';
import { useTurnVoice, wordStarts, type Speaking } from '@/hooks/use-turn-voice';
import { TURN_ICONS } from './turn-icon';

/** Card colours and shapes, in option order. */
const LOOKS: Array<{
  card: string;
  shadow: string;
  ink: string;
  shape: LucideIcon;
  shapeName: string;
}> = [
  {
    card: 'bg-sun-tint border-sun-edge',
    shadow: 'shadow-[0_8px_0_hsl(var(--sun-edge))]',
    ink: 'text-sun-text',
    shape: Circle,
    shapeName: 'circle',
  },
  {
    card: 'bg-sky-tint border-sky-edge',
    shadow: 'shadow-[0_8px_0_hsl(var(--sky-edge))]',
    ink: 'text-sky-text',
    shape: Triangle,
    shapeName: 'triangle',
  },
  {
    card: 'bg-leaf-tint border-leaf-edge',
    shadow: 'shadow-[0_8px_0_hsl(var(--leaf-edge))]',
    ink: 'text-leaf-text',
    shape: Star,
    shapeName: 'star',
  },
];

/** `text` with the word being read lit up. */
function SpokenText({ text, word }: { text: string; word: number | null }) {
  if (word === null || word < 0) return <>{text}</>;
  const starts = wordStarts(text);
  const start = starts[word];
  if (start === undefined) return <>{text}</>;
  const end = start + (/^\S+/.exec(text.slice(start))?.[0].length ?? 0);
  return (
    <>
      {text.slice(0, start)}
      <mark className="rounded-md bg-sun px-1 text-ink">{text.slice(start, end)}</mark>
      {text.slice(end)}
    </>
  );
}

function wordFor(speaking: Speaking | null, key: string): number | null {
  return speaking?.key === key ? speaking.word : null;
}

function Picture({ option, look }: { option: TurnOption; look: (typeof LOOKS)[number] }) {
  const picture = option.picture;
  if (picture?.kind === 'cast') {
    return (
      <Avatar className="h-28 w-28 md:h-32 md:w-32 shrink-0 border-[5px] border-white bg-cream">
        {picture.avatarUrl ? <AvatarImage src={picture.avatarUrl} alt="" className="object-cover" /> : null}
        <AvatarFallback className={cn('bg-cream text-5xl font-extrabold', look.ink)}>{option.display.trim().charAt(0).toUpperCase()}</AvatarFallback>
      </Avatar>
    );
  }
  const Icon = picture?.kind === 'icon' ? TURN_ICONS[picture.icon] : look.shape;
  return <ChoiceArt label={option.display}><Icon className={cn('h-24 w-24 md:h-28 md:w-28 shrink-0', look.ink)} strokeWidth={1.75} aria-hidden="true" /></ChoiceArt>;
}

export type PictureTurnProps = {
  turn: TurnDoc;
  child?: { displayName?: string | null; avatar?: string | null } | null;
  disabled: boolean;
  onChoose: (optionId: string) => void;
  /** The choice animation's styles (use-choice-animation). */
  confirmed?: string | null;
  optionStyle: (optionId: string) => CSSProperties | undefined;
  promptStyle?: CSSProperties;
};

export function PictureTurn({ turn, child, disabled, onChoose, confirmed, optionStyle, promptStyle }: PictureTurnProps) {
  const illustrated = useContext(Illustrated);
  const narration = turn.narration ?? null;
  const readAloud = narration !== null;
  const options = turn.options ?? [];
  const prompt = turn.promptDisplay ?? '';
  const { say, stop, speaking, blocked } = useTurnVoice();
  const [picked, setPicked] = useState<string | null>(null);

  const hearPrompt = () => say('prompt', prompt, narration?.promptUrl ?? null);

  // The storyteller reads the question as the turn arrives.
  useEffect(() => {
    if (readAloud) say('prompt', prompt, narration?.promptUrl ?? null);
    return stop;
    // Once per turn: a new turn is a new component (keyed by index).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const choose = (optionId: string) => {
    stop();
    onChoose(optionId);
  };

  const tap = (option: TurnOption) => {
    if (disabled) return;
    if (!readAloud || picked === option.id) return choose(option.id);
    setPicked(option.id);
    say(option.id, option.display, narration?.optionUrls[option.id] ?? null);
  };

  return (
    <div className="sp-question font-kid text-ink space-y-8 md:space-y-10">
      <div className="flex items-center gap-4 md:gap-6" style={promptStyle}>
        <Avatar className="hidden sm:flex h-20 w-20 md:h-28 md:w-28 shrink-0 border-[5px] border-white bg-sun-tint shadow-[0_6px_0_hsl(var(--sun-line))]">
          {child?.avatar ? <AvatarImage src={child.avatar} alt="" className="object-cover" /> : null}
          <AvatarFallback className="bg-sun-tint text-4xl font-extrabold text-sun-text">{child?.displayName?.charAt(0).toUpperCase() || '?'}</AvatarFallback>
        </Avatar>
        <h1 className="flex-1 text-2xl leading-snug md:text-4xl md:leading-tight font-bold whitespace-pre-line" data-testid="story-prompt">
          <SpokenText text={prompt} word={wordFor(speaking, 'prompt')} />
        </h1>
        {readAloud && (
          <button
            type="button"
            disabled={!!confirmed}
            onClick={hearPrompt}
            aria-label="Hear it again"
            data-testid="story-hear-prompt"
            className={cn(
              'flex h-16 w-16 md:h-24 md:w-24 shrink-0 items-center justify-center rounded-full bg-primary text-ink shadow-[0_6px_0_hsl(var(--amber-edge))]',
              'motion-safe:transition-transform active:translate-y-1 active:shadow-[0_2px_0_hsl(var(--amber-edge))]',
              blocked && 'motion-safe:animate-pulse ring-4 ring-sun',
            )}
          >
            <Volume2 className="h-8 w-8 md:h-11 md:w-11" strokeWidth={2.4} aria-hidden="true" />
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-3 md:gap-7 md:items-start">
        {options.map((option, i) => {
          const look = LOOKS[i % LOOKS.length];
          const Shape = look.shape;
          const isPicked = picked === option.id;
          return (
            <div
              key={option.id}
              className={cn(
                'flex flex-col gap-3 motion-safe:transition-all motion-safe:duration-200',
                picked && !isPicked && 'opacity-40',
                isPicked && '-translate-y-2',
              )}
              style={optionStyle(option.id)}
              data-confirmed={confirmed ? option.id === confirmed : undefined}
              data-testid="story-option-card"
            >
              <button
                type="button"
                data-testid="story-option"
                aria-pressed={readAloud ? isPicked : undefined}
                aria-label={`${option.display} (the ${look.shapeName})`}
                disabled={disabled}
                onClick={() => tap(option)}
                className={cn(
                  'relative flex w-full items-center gap-4 rounded-[28px] border-4 p-4 text-left md:flex-col md:gap-3 md:p-5 md:text-center',
                  'disabled:cursor-not-allowed',
                  look.card,
                  look.shadow,
                  isPicked && 'border-ink',
                )}
              >
                <Shape className={cn('absolute right-3 top-3 h-7 w-7 fill-current', look.ink)} aria-hidden="true" />
                <Picture option={option} look={look} />
                <span className="text-xl leading-snug md:text-2xl font-bold">
                  <SpokenText text={option.display} word={wordFor(speaking, option.id)} />
                </span>
              </button>
              {readAloud && isPicked && (
                <button
                  type="button"
                  data-testid="story-option-choose"
                  disabled={disabled}
                  onClick={() => choose(option.id)}
                  className="flex h-20 items-center justify-center gap-3 rounded-full bg-go text-3xl font-extrabold text-white shadow-[0_6px_0_hsl(var(--go-edge))] motion-safe:transition-transform active:translate-y-1"
                >
                  <Check className="h-8 w-8" strokeWidth={3} aria-hidden="true" />
                  This one!
                </button>
              )}
            </div>
          );
        })}
      </div>

      {readAloud && !picked && (
        <p className="text-center text-xl font-semibold text-sun-text" aria-hidden="true">
          {illustrated && blocked ? 'Tap the speaker to hear the question.' : 'Tap to hear it. Tap again to pick it.'}
        </p>
      )}
    </div>
  );
}
