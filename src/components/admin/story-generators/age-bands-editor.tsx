'use client';
import { LoaderCircle } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/hooks/use-toast';
import { DEFAULT_AGE_BANDS, NO_AGE_BANDS, type ModeAgeBands } from '@/lib/creation-mode-ages';
import type { StoryGenerator } from '@/lib/types';

type AgeKey = Exclude<keyof ModeAgeBands, 'listSecond'>;

const FIELDS: Array<{ key: AgeKey; label: string }> = [
  { key: 'ageFrom', label: 'Offered from age' },
  { key: 'ageTo', label: 'Offered up to age' },
  { key: 'recommendFrom', label: 'Recommended from age' },
  { key: 'recommendTo', label: 'Recommended up to age' },
];

/** The bands in force: each stored field, else the mode's default (as the server reads them). */
function effective(generator: StoryGenerator): ModeAgeBands {
  const defaults = DEFAULT_AGE_BANDS[generator.id] ?? NO_AGE_BANDS;
  const raw = generator as unknown as Record<string, unknown>;
  const pick = (key: AgeKey) => (key in raw ? (typeof raw[key] === 'number' ? (raw[key] as number) : null) : defaults[key]);
  return {
    ageFrom: pick('ageFrom'),
    ageTo: pick('ageTo'),
    recommendFrom: pick('recommendFrom'),
    recommendTo: pick('recommendTo'),
    listSecond: typeof raw.listSecond === 'boolean' ? raw.listSecond : defaults.listSecond,
  };
}

const asText = (value: number | null) => (value === null ? '' : String(value));

/**
 * Which children see this mode in the chooser, and for which ages it is the
 * recommended one (it then leads the list). Empty = no bound. Saving writes all
 * four fields, so the values shown here replace the built-in defaults.
 */
export function AgeBandsEditor({ generator, onSave }: { generator: StoryGenerator; onSave: (bands: ModeAgeBands) => Promise<void> }) {
  const { toast } = useToast();
  const current = useMemo(() => effective(generator), [generator]);
  const [values, setValues] = useState<Record<AgeKey, string>>({
    ageFrom: asText(current.ageFrom),
    ageTo: asText(current.ageTo),
    recommendFrom: asText(current.recommendFrom),
    recommendTo: asText(current.recommendTo),
  });
  const [listSecond, setListSecond] = useState(current.listSecond);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setValues({
      ageFrom: asText(current.ageFrom),
      ageTo: asText(current.ageTo),
      recommendFrom: asText(current.recommendFrom),
      recommendTo: asText(current.recommendTo),
    });
    setListSecond(current.listSecond);
  }, [current]);

  const hasChanges = FIELDS.some(({ key }) => values[key] !== asText(current[key])) || listSecond !== current.listSecond;

  const save = async () => {
    const ages = Object.fromEntries(
      FIELDS.map(({ key }) => [key, values[key].trim() === '' ? null : Math.max(0, Math.round(Number(values[key])))])
    ) as Record<AgeKey, number | null>;
    const bands: ModeAgeBands = { ...ages, listSecond };
    if (Object.values(ages).some((v) => v !== null && !Number.isFinite(v))) {
      toast({ title: 'Error', description: 'Ages must be whole numbers.', variant: 'destructive' });
      return;
    }
    setSaving(true);
    try {
      await onSave(bands);
      toast({ title: 'Saved', description: 'Age bands updated.' });
    } catch (error) {
      toast({ title: 'Error', description: (error as Error).message, variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        A child outside the offered ages does not see this way of making a story. For a child inside the recommended ages it is
        marked recommended and shown first (the first mode in display order wins if several match). Empty means no bound. A child
        with no date of birth sees every mode.
      </p>
      <div className="grid grid-cols-2 gap-4 max-w-md">
        {FIELDS.map(({ key, label }) => (
          <div key={key} className="space-y-1">
            <Label htmlFor={`${key}-${generator.id}`}>{label}</Label>
            <Input
              id={`${key}-${generator.id}`}
              type="number"
              min={0}
              max={18}
              value={values[key]}
              onChange={(e) => setValues((v) => ({ ...v, [key]: e.target.value }))}
              placeholder="any"
            />
          </div>
        ))}
      </div>
      <div className="flex items-center justify-between max-w-md p-3 rounded-lg border bg-muted/30">
        <div className="space-y-0.5">
          <Label htmlFor={`listSecond-${generator.id}`}>List second</Label>
          <p className="text-xs text-muted-foreground">Shown straight after the recommended mode wherever it is offered.</p>
        </div>
        <Switch id={`listSecond-${generator.id}`} checked={listSecond} onCheckedChange={setListSecond} />
      </div>
      <Button onClick={save} disabled={!hasChanges || saving}>
        {saving && <LoaderCircle className="h-4 w-4 animate-spin mr-2" />}
        Save ages
      </Button>
    </div>
  );
}
