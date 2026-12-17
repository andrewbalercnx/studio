'use client';

/**
 * The parts a parent fills in about a child, shared by the guided setup (`/parent/setup`) and the
 * child page (`/parent/children/{childId}`), so each fact has one form. Every part is controlled:
 * the page that holds it saves through `api.people`.
 */
import { useEffect, useRef, useState } from 'react';
import { Check, LoaderCircle, Plus, Volume2, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { useOutOfCreditsToast } from '@/components/purchases/out-of-credits';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';

// ---------------------------------------------------------------------------
// Birthday: month and year (the server stores the 1st of the month)
// ---------------------------------------------------------------------------

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** `YYYY-MM-DD` → `{ year, month }` (month 1–12), or nulls. */
function splitBirthday(value: string | null): { year: string; month: string } {
  const match = value ? /^(\d{4})-(\d{2})/.exec(value) : null;
  return match ? { year: match[1], month: String(Number(match[2])) } : { year: '', month: '' };
}

export function BirthdayPicker({ value, onChange, id = 'birthday' }: { value: string | null; onChange: (value: string | null) => void; id?: string }) {
  // A half-picked birthday (month, no year yet) is held here; the value is set once both are picked.
  const [picked, setPicked] = useState(() => splitBirthday(value));
  useEffect(() => {
    if (value) setPicked(splitBirthday(value));
  }, [value]);
  const { year, month } = picked;
  const thisYear = new Date().getFullYear();
  const years = Array.from({ length: 14 }, (_, i) => String(thisYear - i));
  const set = (nextYear: string, nextMonth: string) => {
    setPicked({ year: nextYear, month: nextMonth });
    onChange(nextYear && nextMonth ? `${nextYear}-${nextMonth.padStart(2, '0')}-01` : null);
  };
  return (
    <div className="flex gap-2" id={id}>
      <Select value={month || undefined} onValueChange={(m) => set(year, m)}>
        <SelectTrigger className="w-40" aria-label="Birthday month" data-testid="birthday-month">
          <SelectValue placeholder="Month" />
        </SelectTrigger>
        <SelectContent>
          {MONTHS.map((name, i) => (
            <SelectItem key={name} value={String(i + 1)}>{name}</SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select value={year || undefined} onValueChange={(y) => set(y, month)}>
        <SelectTrigger className="w-28" aria-label="Birthday year" data-testid="birthday-year">
          <SelectValue placeholder="Year" />
        </SelectTrigger>
        <SelectContent>
          {years.map((y) => (
            <SelectItem key={y} value={y}>{y}</SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

/** "May 2021", for showing a saved birthday. */
export function birthdayText(value: string | null): string | null {
  const { year, month } = splitBirthday(value);
  return year && month ? `${MONTHS[Number(month) - 1]} ${year}` : null;
}

// ---------------------------------------------------------------------------
// Pronouns
// ---------------------------------------------------------------------------

const PRONOUNS = [
  { value: 'she/her', label: 'She' },
  { value: 'he/him', label: 'He' },
  { value: 'they/them', label: 'They' },
];

export function PronounPicker({ value, onChange }: { value: string | null; onChange: (value: string | null) => void }) {
  return (
    <div className="flex gap-2" role="radiogroup" aria-label="Pronouns">
      {PRONOUNS.map((p) => (
        <Button key={p.value} type="button" role="radio" aria-checked={value === p.value} variant={value === p.value ? 'default' : 'outline'} size="sm" onClick={() => onChange(value === p.value ? null : p.value)}>
          {p.label}
        </Button>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Name check: the narrator says the name; only "No" opens the spelling box
// ---------------------------------------------------------------------------

export function NameCheck({
  name,
  pronunciation,
  voiceId,
  onPronunciation,
}: {
  name: string;
  pronunciation: string | null;
  voiceId?: string | null;
  onPronunciation: (value: string | null) => void;
}) {
  const { toast } = useToast();
  const outOfCredits = useOutOfCreditsToast();
  const [state, setState] = useState<'idle' | 'loading' | 'asked' | 'fixing' | 'right'>(pronunciation ? 'fixing' : 'idle');
  const audio = useRef<HTMLAudioElement | null>(null);
  const spoken = (pronunciation ?? '').trim() || name.trim();

  const hear = async () => {
    if (!spoken) return;
    const wasFixing = state === 'fixing';
    setState('loading');
    try {
      audio.current?.pause();
      audio.current = new Audio(await api.speak(spoken, voiceId ?? undefined));
      await audio.current.play();
      setState(wasFixing ? 'fixing' : 'asked');
    } catch (error) {
      setState(wasFixing ? 'fixing' : 'idle');
      if (outOfCredits(error)) return;
      toast({ title: 'Could not play the name', description: error instanceof Error ? error.message : String(error), variant: 'destructive' });
    }
  };

  return (
    <div className="space-y-2" data-testid="name-check">
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" size="sm" onClick={hear} disabled={!spoken || state === 'loading'}>
          {state === 'loading' ? <LoaderCircle className="mr-2 h-4 w-4 animate-spin" /> : <Volume2 className="mr-2 h-4 w-4" />}
          Hear the narrator say it
        </Button>
        {state === 'asked' && (
          <>
            <span className="text-sm">Sounds right?</span>
            <Button type="button" size="sm" variant="outline" onClick={() => setState('right')}>
              <Check className="mr-1 h-4 w-4" /> Yes
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={() => setState('fixing')}>
              No
            </Button>
          </>
        )}
        {state === 'right' && <span className="text-sm text-muted-foreground">Good.</span>}
      </div>
      {state === 'fixing' && (
        <div className="space-y-1">
          <Label htmlFor="name-sound">Spell it how it sounds</Label>
          <Input id="name-sound" value={pronunciation ?? ''} onChange={(e) => onPronunciation(e.target.value || null)} placeholder="e.g. SHIV-on" className="max-w-xs" />
          <p className="text-xs text-muted-foreground">Then hear it again. This is only for the narrator; the books show the name as you wrote it.</p>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Likes and "keep out of stories": tap to add, or type your own
// ---------------------------------------------------------------------------

const LIKES_YOUNG = ['Dinosaurs', 'Animals', 'Trains', 'Diggers', 'Bubbles', 'Dancing', 'The seaside', 'Bedtime songs'];
const LIKES_OLDER = ['Dinosaurs', 'Space', 'Ballet', 'Football', 'Dragons', 'Robots', 'Animals', 'Magic', 'Pirates', 'Building things'];
const KEEP_OUT = ['Spiders', 'The dark', 'Loud noises', 'Dogs', 'Monsters', 'Getting lost'];

/** Suggested likes by age: the youngest get simpler things. */
export function suggestedLikes(dateOfBirth: string | null): string[] {
  const { year } = splitBirthday(dateOfBirth);
  return year && new Date().getFullYear() - Number(year) < 5 ? LIKES_YOUNG : LIKES_OLDER;
}

export function ChipsPicker({
  value,
  onChange,
  suggestions,
  placeholder,
  testId,
  max = 20,
}: {
  value: string[];
  onChange: (value: string[]) => void;
  suggestions: string[];
  placeholder: string;
  testId: string;
  max?: number;
}) {
  const [own, setOwn] = useState('');
  const has = (item: string) => value.some((v) => v.toLowerCase() === item.toLowerCase());
  const add = (item: string) => {
    const text = item.trim();
    if (!text || has(text) || value.length >= max) return;
    onChange([...value, text]);
  };
  const remove = (item: string) => onChange(value.filter((v) => v !== item));
  const offered = suggestions.filter((s) => !has(s));
  return (
    <div className="space-y-2" data-testid={testId}>
      {value.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {value.map((item) => (
            <Badge key={item} className="gap-1">
              {item}
              <button type="button" onClick={() => remove(item)} aria-label={`Remove ${item}`}>
                <X className="h-3 w-3" />
              </button>
            </Badge>
          ))}
        </div>
      )}
      {offered.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {offered.map((s) => (
            <Button key={s} type="button" variant="outline" size="sm" className="h-7 rounded-full" onClick={() => add(s)}>
              <Plus className="mr-1 h-3 w-3" /> {s}
            </Button>
          ))}
        </div>
      )}
      {/* Not a <form>: these parts sit inside other forms. */}
      <div className="flex gap-2">
        <Input
          value={own}
          onChange={(e) => setOwn(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return;
            e.preventDefault();
            add(own);
            setOwn('');
          }}
          placeholder={placeholder}
          className="max-w-xs"
        />
        <Button type="button" variant="outline" size="sm" disabled={!own.trim()} onClick={() => { add(own); setOwn(''); }}>Add</Button>
      </div>
    </div>
  );
}

export function LikesPicker({ value, onChange, dateOfBirth }: { value: string[]; onChange: (value: string[]) => void; dateOfBirth: string | null }) {
  return <ChipsPicker value={value} onChange={onChange} suggestions={suggestedLikes(dateOfBirth)} placeholder="Something else they love" testId="likes-picker" />;
}

export function KeepOutPicker({ value, onChange }: { value: string[]; onChange: (value: string[]) => void }) {
  return <ChipsPicker value={value} onChange={onChange} suggestions={KEEP_OUT} placeholder="Something to leave out" testId="keep-out-picker" />;
}

// ---------------------------------------------------------------------------
// About: a free box with three prompts
// ---------------------------------------------------------------------------

export function AboutBox({ name, value, onChange }: { name: string; value: string | null; onChange: (value: string | null) => void }) {
  const prompts = [`What ${name} loves doing`, `What makes ${name} laugh`, `Something ${name} is proud of`];
  const text = value ?? '';
  const addPrompt = (prompt: string) => onChange(`${text}${text && !text.endsWith('\n') ? '\n' : ''}${prompt}: `);
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1">
        {prompts.map((p) => (
          <Button key={p} type="button" variant="ghost" size="sm" className="h-7 text-xs" onClick={() => addPrompt(p)}>
            <Plus className="mr-1 h-3 w-3" /> {p}
          </Button>
        ))}
      </div>
      <Textarea value={text} onChange={(e) => onChange(e.target.value || null)} rows={4} maxLength={600} placeholder={`Anything that makes a story feel like ${name}'s own`} data-testid="about-box" />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Who's in their world: the four kinds, and who a family member is
// ---------------------------------------------------------------------------

export const FRIEND_TYPES = [
  { value: 'Pet', label: 'A pet', emoji: '🐶' },
  { value: 'Toy', label: 'A toy', emoji: '🧸' },
  { value: 'Family', label: 'Family', emoji: '👵' },
  { value: 'Friend', label: 'A friend', emoji: '🧒' },
] as const;
export type FriendType = (typeof FRIEND_TYPES)[number]['value'];

/** Who a family member is, stored as the relationship the story engine reads. */
export const FAMILY_ROLES = [
  { value: 'grandmother', label: 'Grandma' },
  { value: 'grandfather', label: 'Grandpa' },
  { value: 'mother', label: 'Mum' },
  { value: 'father', label: 'Dad' },
  { value: 'sister', label: 'Sister' },
  { value: 'brother', label: 'Brother' },
  { value: 'aunt', label: 'Aunt' },
  { value: 'uncle', label: 'Uncle' },
  { value: 'cousin', label: 'Cousin' },
];

export function FriendTypePicker({ value, onChange }: { value: FriendType | null; onChange: (value: FriendType) => void }) {
  return (
    <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-label="Who is it?">
      {FRIEND_TYPES.map((t) => (
        <button
          key={t.value}
          type="button"
          role="radio"
          aria-checked={value === t.value}
          onClick={() => onChange(t.value)}
          className={cn('flex flex-col items-center gap-1 rounded-lg border p-2 text-sm transition', value === t.value ? 'border-primary bg-primary/10' : 'hover:bg-muted')}
        >
          <span className="text-3xl" aria-hidden>{t.emoji}</span>
          {t.label}
        </button>
      ))}
    </div>
  );
}

export function FamilyRolePicker({ value, onChange }: { value: string | null; onChange: (value: string | null) => void }) {
  return (
    <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="Who are they?">
      {FAMILY_ROLES.map((r) => (
        <Button key={r.value} type="button" role="radio" aria-checked={value === r.value} size="sm" variant={value === r.value ? 'default' : 'outline'} className="h-7" onClick={() => onChange(value === r.value ? null : r.value)}>
          {r.label}
        </Button>
      ))}
    </div>
  );
}

/** "Grandma", "A pet", for a character's card. */
export function friendLabel(type: string | null, relationship: string | null): string {
  if (type === 'Family') return FAMILY_ROLES.find((r) => r.value === relationship)?.label ?? 'Family';
  return FRIEND_TYPES.find((t) => t.value === type)?.label ?? 'A friend';
}
