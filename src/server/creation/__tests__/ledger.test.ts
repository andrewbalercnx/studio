import { describe, expect, it } from 'vitest';
import { applyLedgerUpdate, EMPTY_LEDGER, kindsOverLimit, ledgerBeatSection, ledgerEndingSection, ledgerSummary, newcomerCheckPrompt, newcomerRetryRule, openThreads, unplantedSeeds } from '../ledger';
import { storyTypeAuthoredSchema } from '@/lib/story-type-schema';

describe('story ledger', () => {
  it('merges characters and things by name, threads by id; a resolved thread stays resolved', () => {
    let ledger = applyLedgerUpdate(EMPTY_LEDGER, {
      characters: [{ name: 'Mo', note: 'the moon mouse, on the moon' }],
      things: [{ name: 'the map', note: 'in the bottle' }],
      threads: [
        { id: 't1', kind: 'Riddle', text: 'what is the riddle on the map?', status: 'open' },
        { id: 'T2', kind: 'clue', text: 'a feather', status: 'open' },
      ],
    });
    ledger = applyLedgerUpdate(ledger, {
      characters: [{ name: 'mo', note: 'came home in the rocket' }],
      threads: [{ id: 'T1', kind: 'riddle', text: 'x', status: 'resolved', resolution: 'the answer is an echo' }],
    });
    ledger = applyLedgerUpdate(ledger, { threads: [{ id: 'T1', kind: 'riddle', text: 'x', status: 'open' }] });
    expect(ledger.characters).toEqual([{ name: 'mo', note: 'came home in the rocket' }]);
    expect(ledger.things).toEqual([{ name: 'the map', note: 'in the bottle' }]);
    expect(ledger.threads[0]).toEqual({ id: 'T1', kind: 'riddle', text: 'what is the riddle on the map?', status: 'resolved', resolution: 'the answer is an echo' });
    expect(openThreads(ledger).map((t) => t.id)).toEqual(['T2']);
    expect(ledgerSummary(ledger)).toEqual({ threads: 2, open: 1, byKind: { riddle: 1, clue: 1 }, characters: 1, things: 1 });
  });

  it('tells the beat when the open-thread limit is reached', () => {
    const ledger = applyLedgerUpdate(EMPTY_LEDGER, {
      threads: [
        { id: 'T1', kind: 'clue', text: 'a', status: 'open' },
        { id: 'T2', kind: 'suspect', text: 'b', status: 'open' },
      ],
    });
    const section = ledgerBeatSection(ledger, { threadKinds: [{ kind: 'clue', meaning: 'a clue', max: 4 }, { kind: 'suspect', meaning: 'who might have done it', max: 2 }], maxOpen: 2 }, false);
    expect(section).toContain('2 threads are open, the most this story allows. Open no new thread in this beat');
    expect(section).toContain('- clue: a clue. 1 of at most 4 in the whole story: you may add 3 more.');
  });
  it('finds named items still to plant, and kinds a beat took past their limit', () => {
    const kind = { kind: 'missing', meaning: 'm', exactly: 3, seeds: ['the cake', 'the cups'] };
    const before = applyLedgerUpdate(EMPTY_LEDGER, { threads: [{ id: 'T1', kind: 'missing', text: 'The Cake', status: 'open' }] });
    expect(unplantedSeeds(before, kind)).toEqual(['the cups']);
    const after = applyLedgerUpdate(before, { threads: [{ id: 'T2', kind: 'missing', text: 'a', status: 'open' }, { id: 'T3', kind: 'missing', text: 'b', status: 'open' }, { id: 'T4', kind: 'missing', text: 'c', status: 'open' }] });
    expect(kindsOverLimit(before, after, { threadKinds: [kind] })).toEqual([{ kind: 'missing', limit: 3, count: 4 }]);
    expect(kindsOverLimit(after, after, { threadKinds: [kind] })).toEqual([]);
  });

  it('at the last beat, asks for what the story still owes', () => {
    const section = ledgerBeatSection(EMPTY_LEDGER, { threadKinds: [{ kind: 'riddle', meaning: 'r', exactly: 1, seeds: ['the echo riddle'] }] }, true);
    expect(section).toContain('Plant what the story still owes now (1 more riddle ("the echo riddle")), and open nothing else');
  });

  it('refuses max with exactly, more named items than allowed, and a kind given twice', () => {
    const base = { name: 'N', shortDescription: 'S', arcTemplate: { steps: [{ id: 'a', label: 'A' }] }, promptConfig: { roleDefinition: 'R', storyBeatInstructions: 'B' } };
    const withLedger = (ledger: unknown) => storyTypeAuthoredSchema.safeParse({ ...base, promptConfig: { ...base.promptConfig, ledger } });
    expect(withLedger({ threadKinds: [{ kind: 'clue', meaning: 'm', max: 2, exactly: 2 }] }).success).toBe(false);
    expect(withLedger({ threadKinds: [{ kind: 'clue', meaning: 'm', max: 1, seeds: ['a', 'b'] }] }).success).toBe(false);
    expect(withLedger({ threadKinds: [{ kind: 'clue', meaning: 'm' }, { kind: 'clue', meaning: 'n' }] }).success).toBe(false);
    expect(withLedger({ threadKinds: [{ kind: 'clue', meaning: 'm', exactly: 2, seeds: ['a'] }] }).success).toBe(true);
  });

  it('the newcomer check covers things that answer a thread, not only people and animals', () => {
    // Pirate, 2026-12-15: the stomping boots on the beach became "Lily's big toy robot", a robot the story never showed.
    const ledger = applyLedgerUpdate(EMPTY_LEDGER, {
      characters: [{ name: 'Lily', note: 'on the rival boat' }],
      things: [{ name: 'the old map', note: 'in Noah\'s hands' }],
      threads: [{ id: 'T1', kind: 'question', text: 'who made the stomping boots on the beach', status: 'open' }],
    });
    const endings = [{ id: 'A', text: "The stomping boots belonged to Lily's big toy robot." }];
    const prompt = newcomerCheckPrompt(ledger, 'Loud stomping boots echoed down the beach.', endings);
    expect(prompt).toContain('THINGS:\n- the old map: in Noah\'s hands');
    expect(prompt).toContain('OPEN THREADS (what the endings answer):\n- [T1] question: who made the stomping boots on the beach');
    expect(prompt).toContain('a toy, robot, machine, creature or object nobody had seen');
    expect(prompt).toContain('what is found inside something the story already showed (the treasure in a chest');
    expect(prompt).toContain('the ponies in a stable');
    expect(ledgerEndingSection(ledger)).toContain('nobody and nothing new (no new person, animal, toy, robot, machine or object) turns out to be the answer to a thread');
    expect(newcomerRetryRule(new Map([['A', ['a toy robot']]]))).toContain('ending A brought in a toy robot. Write all three again. Each one explains everything only with the characters and things already in the story');
  });
});
