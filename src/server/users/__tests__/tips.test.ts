import { describe, expect, it } from 'vitest';
import { FakeFirestore } from '../../testing/fake-firestore';
import { claimTip } from '../tips';

describe('claimTip', () => {
  it('shows a tip the first time only, and refuses an unknown tip', async () => {
    const db = new FakeFirestore().asFirestore();
    await db.collection('users').doc('u1').set({ email: 'a@b.c' });
    expect(await claimTip(db, 'u1', 'storyCreation')).toEqual({ show: true });
    expect(await claimTip(db, 'u1', 'storyCreation')).toEqual({ show: false });
    expect(await claimTip(db, 'u1', 'artGeneration')).toEqual({ show: true });
    expect((await db.collection('users').doc('u1').get()).data()).toEqual({ email: 'a@b.c', tipsSeen: { storyCreation: true, artGeneration: true } });
    await expect(claimTip(db, 'u1', 'tour')).rejects.toMatchObject({ code: 'UNKNOWN_TIP' });
  });
});
