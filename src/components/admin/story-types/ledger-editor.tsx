'use client';
import { Plus, X } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { DEFAULT_LEDGER_CONFIG, LEDGER_HELP, type StoryLedgerConfig } from '@/lib/story-type-schema';

type ThreadKind = StoryLedgerConfig['threadKinds'][number];
type LimitMode = 'none' | 'max' | 'exactly';

function limitMode(k: ThreadKind): LimitMode {
  return k.exactly !== undefined ? 'exactly' : k.max !== undefined ? 'max' : 'none';
}

function withLimit(k: ThreadKind, mode: LimitMode, count: number | undefined): ThreadKind {
  const { max: _max, exactly: _exactly, ...rest } = k;
  if (mode === 'none' || count === undefined) return rest;
  return mode === 'max' ? { ...rest, max: count } : { ...rest, exactly: count };
}

function numberOrUndefined(raw: string): number | undefined {
  const n = parseInt(raw, 10);
  return Number.isFinite(n) ? n : undefined;
}

/** One thread kind: kind, meaning, its limit (none, up to, exactly) and its named items. */
function ThreadKindRow({ value, onChange, onRemove }: { value: ThreadKind; onChange: (k: ThreadKind) => void; onRemove: () => void }) {
  const [newSeed, setNewSeed] = useState('');
  const mode = limitMode(value);
  const count = value.exactly ?? value.max;
  const seeds = value.seeds ?? [];
  const addSeed = () => {
    if (!newSeed.trim()) return;
    onChange({ ...value, seeds: [...seeds, newSeed.trim()] });
    setNewSeed('');
  };
  const removeSeed = (index: number) => {
    const next = seeds.filter((_, i) => i !== index);
    const { seeds: _seeds, ...rest } = value;
    onChange(next.length ? { ...rest, seeds: next } : rest);
  };
  return (
    <div className="space-y-3 rounded-lg border p-3">
      <div className="flex items-start gap-2">
        <div className="w-40 space-y-1">
          <Label className="text-xs text-muted-foreground" title={LEDGER_HELP.kind}>Kind</Label>
          <Input value={value.kind} onChange={(e) => onChange({ ...value, kind: e.target.value.toLowerCase() })} placeholder="clue" />
        </div>
        <div className="flex-1 space-y-1">
          <Label className="text-xs text-muted-foreground" title={LEDGER_HELP.meaning}>Meaning</Label>
          <Input value={value.meaning} onChange={(e) => onChange({ ...value, meaning: e.target.value })} placeholder="something the detective finds and treats as a lead" />
        </div>
        <Button variant="ghost" size="sm" className="mt-5" onClick={onRemove} aria-label="Remove thread kind">
          <X className="h-4 w-4" />
        </Button>
      </div>
      <div className="flex items-end gap-2">
        <div className="w-40 space-y-1">
          <Label className="text-xs text-muted-foreground">How many</Label>
          <Select value={mode} onValueChange={(m) => onChange(withLimit(value, m as LimitMode, count ?? Math.max(1, seeds.length)))}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="none">No limit</SelectItem>
              <SelectItem value="max">Up to</SelectItem>
              <SelectItem value="exactly">Exactly</SelectItem>
            </SelectContent>
          </Select>
        </div>
        {mode !== 'none' && (
          <Input
            className="w-20"
            type="number"
            min={1}
            max={12}
            value={count ?? ''}
            onChange={(e) => onChange(withLimit(value, mode, numberOrUndefined(e.target.value)))}
          />
        )}
        <p className="pb-2 text-xs text-muted-foreground">{mode === 'exactly' ? LEDGER_HELP.exactly : mode === 'max' ? LEDGER_HELP.max : ''}</p>
      </div>
      <div className="space-y-1">
        <Label className="text-xs text-muted-foreground" title={LEDGER_HELP.seeds}>Named items (optional)</Label>
        <div className="flex flex-wrap gap-2">
          {seeds.map((seed, index) => (
            <span key={`${seed}-${index}`} className="inline-flex items-center gap-1 rounded bg-muted px-2 py-1 text-sm">
              {seed}
              <button type="button" onClick={() => removeSeed(index)} aria-label={`Remove ${seed}`}>
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
        <div className="flex gap-2">
          <Input value={newSeed} onChange={(e) => setNewSeed(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addSeed()} placeholder="the birthday cake" />
          <Button variant="outline" size="sm" onClick={addSeed}>
            <Plus className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}

/**
 * The story ledger of a story type (`promptConfig.ledger`): which threads it
 * tracks, how many of each, which are named, and how many may be open at once.
 * Without one the engine uses the default kinds, shown greyed.
 */
export function LedgerEditor({ value, onChange }: { value: StoryLedgerConfig | undefined; onChange: (ledger: StoryLedgerConfig | undefined) => void }) {
  if (!value) {
    return (
      <div className="space-y-2">
        <Label>Story Ledger</Label>
        <p className="text-xs text-muted-foreground">{LEDGER_HELP.ledger}</p>
        <div className="rounded-lg border border-dashed p-3 text-sm text-muted-foreground">
          <p className="mb-2">Not set: the engine uses its defaults.</p>
          <ul className="mb-3 list-disc pl-5">
            {DEFAULT_LEDGER_CONFIG.threadKinds.map((k) => (
              <li key={k.kind}>
                <span className="font-medium">{k.kind}</span>: {k.meaning}
              </li>
            ))}
            <li>at most {DEFAULT_LEDGER_CONFIG.maxOpen} open at once</li>
          </ul>
          <Button variant="outline" size="sm" onClick={() => onChange(structuredClone(DEFAULT_LEDGER_CONFIG))}>
            Set this story&apos;s own ledger
          </Button>
        </div>
      </div>
    );
  }
  const setKind = (index: number, k: ThreadKind) => onChange({ ...value, threadKinds: value.threadKinds.map((old, i) => (i === index ? k : old)) });
  const removeKind = (index: number) => {
    const threadKinds = value.threadKinds.filter((_, i) => i !== index);
    onChange(threadKinds.length ? { ...value, threadKinds } : undefined);
  };
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <Label>Story Ledger</Label>
        <Button variant="ghost" size="sm" onClick={() => onChange(undefined)}>
          Use the defaults
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">{LEDGER_HELP.ledger}</p>
      <p className="text-xs text-muted-foreground">Named items: {LEDGER_HELP.seeds}</p>
      {value.threadKinds.map((k, index) => (
        <ThreadKindRow key={index} value={k} onChange={(next) => setKind(index, next)} onRemove={() => removeKind(index)} />
      ))}
      {value.threadKinds.length < 6 && (
        <Button variant="outline" size="sm" onClick={() => onChange({ ...value, threadKinds: [...value.threadKinds, { kind: '', meaning: '' }] })}>
          <Plus className="mr-1 h-4 w-4" /> Add a thread kind
        </Button>
      )}
      <div className="flex items-center gap-2">
        <Label htmlFor="maxOpen" className="text-xs text-muted-foreground" title={LEDGER_HELP.maxOpen}>
          Most open at once
        </Label>
        <Input
          id="maxOpen"
          className="w-20"
          type="number"
          min={1}
          max={12}
          value={value.maxOpen ?? ''}
          onChange={(e) => {
            const n = numberOrUndefined(e.target.value);
            const { maxOpen: _m, ...rest } = value;
            onChange(n === undefined ? rest : { ...rest, maxOpen: n });
          }}
        />
        <span className="text-xs text-muted-foreground">{LEDGER_HELP.maxOpen}</span>
      </div>
    </div>
  );
}
