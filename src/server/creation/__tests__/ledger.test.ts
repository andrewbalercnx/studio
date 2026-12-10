import { describe, expect, it } from 'vitest';
import { applyLedgerUpdate, EMPTY_LEDGER, ledgerBeatSection, ledgerConfigFrom, ledgerSummary, openThreads } from '../ledger';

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

  it('reads a stored config and ignores an unusable one', () => {
    expect(ledgerConfigFrom({ threadKinds: [{ kind: 'clue', meaning: 'x', max: 4.7 }, { meaning: 'no kind' }], maxOpen: 3 })).toEqual({ threadKinds: [{ kind: 'clue', meaning: 'x', max: 4 }], maxOpen: 3 });
    expect(ledgerConfigFrom({ threadKinds: [] })).toBeNull();
    expect(ledgerConfigFrom('nope')).toBeNull();
  });
});
