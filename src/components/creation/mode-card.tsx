import { BookOpen, MessageCircle, Sparkles, Star, Users, Wand2, Compass } from 'lucide-react';
import type { CreationModeView } from '@/lib/stories/types';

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

export function ModeIcon({ iconName, className }: { iconName: string | null; className?: string }) {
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

const hints: Record<CreationModeView['modeId'], string> = {
  wizard: 'Pick pictures and answer questions.',
  freeplay: 'Tell me your own ideas.',
  guided: 'We’ll build a story one step at a time.',
  adventure: 'Choose what happens next.',
  friends: 'Make a story with friends.',
};

export function ModeCard({ mode, onClick, disabled, tone, compact }: { compact?: boolean; mode: CreationModeView; onClick: () => void; disabled?: boolean; tone: number }) {
  const cardTone = CARD_TONES[tone % CARD_TONES.length];
  if (compact) return (
    <button type="button" data-testid="mode-card" data-mode-id={mode.modeId}
      disabled={disabled} onClick={onClick}
      className={`flex w-full items-center gap-3 rounded-3xl border-2 p-4 text-left text-ink shadow-md motion-safe:transition-transform motion-safe:active:scale-95 ${cardTone}`}>
      <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-white/80 shadow-sm">
        <ModeIcon iconName={mode.icon} className="size-7" />
      </span>
      <span className="min-w-0 flex-1">
        {mode.recommended && <span className="block text-sm font-bold text-teal-900">Great first story</span>}
        <span className="block text-xl font-bold">{mode.name}</span>
        <span className="block text-base leading-snug">{hints[mode.modeId] ?? mode.description}</span>
      </span>
      <span aria-hidden="true" className="text-2xl">›</span>
    </button>
  );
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
