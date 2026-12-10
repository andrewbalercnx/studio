/**
 * The story ledger: what a multi-call story has set up and still owes the reader.
 *
 * A story written one beat at a time forgets its own promises. Sprint 5 of the
 * creation eval found the mystery planting 10–12 clues and explaining two, a
 * culprit who first appeared in the reveal, and a T-rex left on the moon. The
 * prompts already said "at most four clues"; each beat could not count. The
 * ledger is the memory each call reads and updates:
 *
 *   characters  who is in the story, who they are and where they are now
 *   things      objects that matter to the plot (a map, a key, a lost shell)
 *   threads     anything opened that the ending must close: a clue, a suspect,
 *               a riddle, a promise, a problem. Each has a kind and a status.
 *
 * A story type may name its thread kinds and limits (`promptConfig.ledger`);
 * without one, generic kinds apply. The ledger lives in `modeState.ledger`.
 * Used by `adventure`; written mode-agnostic so freeplay and guided can adopt it.
 */
import { z } from 'zod';
import type { StoryLedgerConfig } from '@/lib/types';

export type LedgerEntry = { name: string; note: string };
export type LedgerThread = { id: string; kind: string; text: string; status: 'open' | 'resolved'; resolution?: string };
export type StoryLedger = { characters: LedgerEntry[]; things: LedgerEntry[]; threads: LedgerThread[] };

export const EMPTY_LEDGER: StoryLedger = { characters: [], things: [], threads: [] };

/** Kinds used when a story type names none. */
export const DEFAULT_LEDGER_CONFIG: StoryLedgerConfig = {
  threadKinds: [
    { kind: 'question', meaning: 'a mystery, riddle or question the story has raised' },
    { kind: 'problem', meaning: 'something that has gone wrong and still needs putting right' },
    { kind: 'promise', meaning: 'something a character set out, promised or needs to do' },
  ],
  maxOpen: 3,
};

const MAX_ENTRIES = 24;
const NOTE = 200;

/** What the model returns with each beat: only what this beat added or changed. */
export const ledgerUpdateSchema = z
  .object({
    characters: z
      .array(z.object({ name: z.string(), note: z.string().describe('Who they are and where they are now') }))
      .default([])
      .describe('Characters this beat introduced, or whose situation changed (e.g. they were left somewhere)'),
    things: z
      .array(z.object({ name: z.string(), note: z.string().describe('What it is and where it is now') }))
      .default([])
      .describe('Objects that matter to the plot that this beat introduced or moved'),
    threads: z
      .array(
        z.object({
          id: z.string().describe('A short id: reuse an existing id to update a thread, or a new one like "T4"'),
          kind: z.string().describe('One of the thread kinds listed in the ledger'),
          text: z.string().describe('What is open, in a few words'),
          status: z.enum(['open', 'resolved']),
          resolution: z.string().optional().describe('For a resolved thread: how it was answered'),
        })
      )
      .default([])
      .describe('Threads this beat opened, and threads it resolved'),
  })
  .describe('The story ledger changes in this beat. Empty arrays if nothing changed.');
export type LedgerUpdate = z.input<typeof ledgerUpdateSchema>;

/** A stored `promptConfig.ledger`, or null when it is missing or unusable. */
export function ledgerConfigFrom(raw: unknown): StoryLedgerConfig | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const kinds = Array.isArray(r.threadKinds)
    ? r.threadKinds
        .filter((k): k is Record<string, unknown> => !!k && typeof k === 'object' && typeof (k as { kind?: unknown }).kind === 'string')
        .map((k) => ({
          kind: String(k.kind).trim(),
          meaning: typeof k.meaning === 'string' ? k.meaning : '',
          ...(typeof k.max === 'number' && k.max > 0 ? { max: Math.floor(k.max) } : {}),
        }))
        .filter((k) => k.kind)
    : [];
  if (kinds.length === 0) return null;
  return { threadKinds: kinds, ...(typeof r.maxOpen === 'number' && r.maxOpen > 0 ? { maxOpen: Math.floor(r.maxOpen) } : {}) };
}

export function ledgerOf(modeState: Record<string, unknown>): StoryLedger {
  const raw = modeState.ledger as Partial<StoryLedger> | undefined;
  return {
    characters: Array.isArray(raw?.characters) ? raw.characters : [],
    things: Array.isArray(raw?.things) ? raw.things : [],
    threads: Array.isArray(raw?.threads) ? raw.threads : [],
  };
}

function clip(text: string): string {
  const t = text.trim().replace(/\s+/g, ' ');
  return t.length > NOTE ? `${t.slice(0, NOTE - 1)}…` : t;
}

function mergeEntries(current: LedgerEntry[], updates: LedgerEntry[]): LedgerEntry[] {
  const out = [...current];
  for (const u of updates) {
    const name = u.name.trim();
    if (!name) continue;
    const at = out.findIndex((e) => e.name.toLowerCase() === name.toLowerCase());
    const entry = { name, note: clip(u.note) };
    if (at >= 0) out[at] = entry;
    else if (out.length < MAX_ENTRIES) out.push(entry);
  }
  return out;
}

/**
 * Apply one beat's updates. A thread is matched by id; a thread once resolved
 * stays resolved. A new thread is kept even past its kind's limit: the ledger
 * records what the story says, and the next prompt shows the overrun.
 */
export function applyLedgerUpdate(ledger: StoryLedger, update: LedgerUpdate | undefined | null): StoryLedger {
  if (!update) return ledger;
  const threads = [...ledger.threads];
  for (const u of update.threads ?? []) {
    const id = u.id.trim().toUpperCase();
    if (!id || !u.text.trim()) continue;
    const at = threads.findIndex((t) => t.id === id);
    if (at >= 0) {
      const old = threads[at];
      const status = old.status === 'resolved' || u.status === 'resolved' ? 'resolved' : 'open';
      threads[at] = { ...old, status, ...(u.resolution ? { resolution: clip(u.resolution) } : {}) };
    } else if (threads.length < MAX_ENTRIES) {
      threads.push({ id, kind: u.kind.trim().toLowerCase() || 'question', text: clip(u.text), status: u.status, ...(u.resolution ? { resolution: clip(u.resolution) } : {}) });
    }
  }
  return {
    characters: mergeEntries(ledger.characters, update.characters ?? []),
    things: mergeEntries(ledger.things, update.things ?? []),
    threads,
  };
}

export function openThreads(ledger: StoryLedger): LedgerThread[] {
  return ledger.threads.filter((t) => t.status === 'open');
}

/** Threads ever opened, by kind. */
export function threadCounts(ledger: StoryLedger): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const t of ledger.threads) counts[t.kind] = (counts[t.kind] ?? 0) + 1;
  return counts;
}

function ledgerLines(ledger: StoryLedger): string[] {
  const lines: string[] = [];
  lines.push('Characters:');
  lines.push(...(ledger.characters.length ? ledger.characters.map((c) => `- ${c.name}: ${c.note}`) : ['- (none recorded yet)']));
  if (ledger.things.length) {
    lines.push('Things that matter:');
    lines.push(...ledger.things.map((t) => `- ${t.name}: ${t.note}`));
  }
  const open = openThreads(ledger);
  lines.push('Open threads (the ending must close every one):');
  lines.push(...(open.length ? open.map((t) => `- [${t.id}] ${t.kind}: ${t.text}`) : ['- (none)']));
  const resolved = ledger.threads.filter((t) => t.status === 'resolved');
  if (resolved.length) {
    lines.push('Resolved threads:');
    lines.push(...resolved.map((t) => `- [${t.id}] ${t.kind}: ${t.text}${t.resolution ? ` → ${t.resolution}` : ''}`));
  }
  return lines;
}

/** The ledger section of a beat prompt. `lastBeat`: the endings come next. */
export function ledgerBeatSection(ledger: StoryLedger, config: StoryLedgerConfig, lastBeat: boolean): string {
  const counts = threadCounts(ledger);
  const open = openThreads(ledger).length;
  const kinds = config.threadKinds.map((k) => {
    const used = counts[k.kind] ?? 0;
    if (k.max === undefined) return `- ${k.kind}: ${k.meaning}`;
    const left = Math.max(0, k.max - used);
    return `- ${k.kind}: ${k.meaning}. ${used} of at most ${k.max} in the whole story${left === 0 ? ': add no more' : `: you may add ${left} more`}.`;
  });
  const rules = [
    'Stay consistent with the ledger: a character or thing stays who and where it is unless this beat moves it.',
    'Every clue, suspect or other thread the paragraph shows counts against its limit, so plant only as many as are left.',
    `Thread kinds this story uses:\n${kinds.join('\n')}`,
  ];
  // A kind at its limit gets a concrete ban with the list to reuse: "add no more" alone was
  // ignored (a local re-test reached 8 clues against a limit of 4).
  for (const k of config.threadKinds) {
    if (k.max === undefined || (counts[k.kind] ?? 0) < k.max) continue;
    const found = ledger.threads.filter((t) => t.kind === k.kind).map((t) => `"${t.text}"`).join('; ');
    rules.push(`NO NEW ${k.kind.toUpperCase()}: the story already has all ${k.max} it may have (${found}). This paragraph must not show anything new of this kind${k.kind === 'clue' || /clue|points to/i.test(k.meaning) ? ': no new marks, prints, sounds, smells, objects found or odd details' : ''}. Use only the ones above: look at them again, put them together, or let a character explain one.`);
  }
  if (lastBeat) rules.push('This is the last beat before the endings. Open no new thread; move the open ones towards their answers.');
  else if (config.maxOpen !== undefined && open >= config.maxOpen) {
    rules.push(`${open} threads are open, the most this story allows. Open no new thread in this beat; move one towards its answer.`);
  } else if (config.maxOpen !== undefined) rules.push(`Never have more than ${config.maxOpen} threads open at once.`);
  rules.push('Anyone who turns out to matter at the end (who did it, who helps) must already be in the story before the ending.');
  return ['=== STORY LEDGER ===', 'What the story has set up so far.', ...ledgerLines(ledger), '', 'Ledger rules:', ...rules.map((r) => `• ${r}`)].join('\n');
}

/** The next free thread id ("T4" after T1–T3). */
function nextThreadId(ledger: StoryLedger): string {
  const n = ledger.threads.reduce((max, t) => Math.max(max, Number(/^T(\d+)$/.exec(t.id)?.[1] ?? 0)), 0);
  return `T${n + 1}`;
}

/**
 * The prompt for the ledger keeper: a separate call that reads one new
 * paragraph and records it. The storyteller recorded its own beats at first and
 * missed about one clue in three on production (a feather filed as an object,
 * prints never recorded), so the count it was given was too low. One task per
 * call: the keeper only reads and records.
 */
export function ledgerRecordPrompt(ledger: StoryLedger, config: StoryLedgerConfig, paragraph: string, childWords: string | null): string {
  const kinds = config.threadKinds.map((k) => `- ${k.kind}: ${k.meaning}`).join('\n');
  return [
    "You keep the ledger of a children's story that is written one paragraph at a time. Read the NEW PARAGRAPH and return ledgerUpdates: only what it adds or changes. Record only what the paragraph says; invent nothing.",
    '',
    'Record:',
    '- characters: every person or creature that appears for the first time, named or not (a shadow with a fluffy tail is a character), and anyone whose place changed. Note who they are and where they are now.',
    '- things: every object that matters to the plot.',
    `- threads: everything the paragraph opens that the ending must answer, one thread per item, using these kinds:\n${kinds}`,
    '  Something newly noticed that might point to the answer (marks, prints, a sound, a smell, something found, left behind or out of place) is a thread of the clue-like kind above, even if you also list it as a thing. Two clues in one sentence are two threads.',
    '  Looking again at a clue already in the ledger, or working out what it means, is not a new clue: leave that thread as it is, or resolve it if it is now explained.',
    `- New thread ids continue from ${nextThreadId(ledger)}. To resolve a thread the paragraph answers, repeat its id with status "resolved" and how it was answered.`,
    '',
    'CURRENT LEDGER:',
    ...ledgerLines(ledger),
    ...(childWords ? ['', `THE CHILD'S LAST MOVE: ${childWords}`] : []),
    '',
    'NEW PARAGRAPH:',
    paragraph,
  ].join('\n');
}

/** The ledger section of the endings prompt. */
export function ledgerEndingSection(ledger: StoryLedger): string {
  const open = openThreads(ledger);
  const close = open.length
    ? `Every ending must close every open thread above, plainly enough for the child to see how: ${open.map((t) => `[${t.id}]`).join(', ')}.`
    : 'No threads are open; each ending simply brings the story home.';
  return [
    '=== STORY LEDGER ===',
    ...ledgerLines(ledger),
    '',
    'Ledger rules for the endings:',
    `• ${close}`,
    '• Explain things only with characters and things already in the ledger or the story: nobody new arrives to explain anything.',
    '• Every character who travelled with the hero ends up safely where they belong (home, or a goodbye if they live somewhere else). Nobody is left behind.',
  ].join('\n');
}

/** The ledger section of the compile prompt. */
export function ledgerCompileSection(ledger: StoryLedger): string {
  return [
    '**STORY LEDGER (what the story set up; check the polished story against it):**',
    ...ledgerLines(ledger),
    '',
    '- By the end of the polished story every thread above is closed, the way the chosen ending closes it.',
    '- Do not add a character, clue or object that is not in the draft. Nobody new explains the ending.',
    '- Every character who travelled with the hero ends up where they belong.',
  ].join('\n');
}

/** A one-line summary for logs and the eval judge. */
export function ledgerSummary(ledger: StoryLedger): { threads: number; open: number; byKind: Record<string, number>; characters: number; things: number } {
  return {
    threads: ledger.threads.length,
    open: openThreads(ledger).length,
    byKind: threadCounts(ledger),
    characters: ledger.characters.length,
    things: ledger.things.length,
  };
}
