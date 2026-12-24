import { describe, expect, it, vi } from 'vitest';
import { FakeFirestore } from '../../testing/fake-firestore';
import { recordingMailer } from '../../parent-email/testing';
import type { VerifiedUser } from '../../http/auth';
import { CLOSURE_GRACE_DAYS, closeAccount, closureView, keepAccount, type ClosureDeps } from '../closure';
import { eraseFamily, type ErasureDeps } from '../erase';
import { runClosures } from '../index';

const NOW = new Date('2026-12-24T09:00:00Z');
const parent = (authAgoMs: number): VerifiedUser => ({
  uid: 'p1',
  email: 'parent@family.test',
  claims: { auth_time: Math.floor((NOW.getTime() - authAgoMs) / 1000) } as VerifiedUser['claims'],
});

function closureDeps(fake: FakeFirestore, plan: string | null) {
  const stops: Array<[string, boolean]> = [];
  const mailer = recordingMailer({ p1: 'parent@family.test' });
  const deps: ClosureDeps = {
    db: fake.asFirestore(),
    mailer,
    renewingPlanOf: async () => plan,
    setPlanStops: async (id, s) => void stops.push([id, s]),
    now: () => NOW,
  };
  return { deps, stops, mailer };
}

describe('closing an account', () => {
  it('needs a password sign-in in the last five minutes', async () => {
    const fake = new FakeFirestore();
    const { deps } = closureDeps(fake, null);
    await expect(closeAccount(deps, parent(10 * 60_000))).rejects.toMatchObject({ status: 403, code: 'REAUTH_REQUIRED' });
    expect(fake.store.get('users/p1')).toBeUndefined();
  });

  it('keeps the account 30 days, stops the plan renewing, and sends one email', async () => {
    const fake = new FakeFirestore();
    const { deps, stops, mailer } = closureDeps(fake, 'sub_1');
    const closure = await closeAccount(deps, parent(60_000));
    expect(closure).toEqual({ requestedAt: NOW.toISOString(), deletesOn: new Date(NOW.getTime() + CLOSURE_GRACE_DAYS * 86_400_000).toISOString() });
    expect(stops).toEqual([['sub_1', true]]);
    expect(mailer.sent).toHaveLength(1);
    expect(mailer.sent[0].subject).toBe('Your StoryPic account will be deleted on 23 January 2027');

    // Asking again changes nothing and sends nothing.
    expect(await closeAccount(deps, parent(60_000))).toEqual(closure);
    expect(mailer.sent).toHaveLength(1);
    expect(closureView(fake.store.get('users/p1')?.closure)).toEqual(closure);
  });

  it('keeping the account clears the closure and lets the plan renew', async () => {
    const fake = new FakeFirestore();
    const { deps, stops } = closureDeps(fake, 'sub_1');
    await closeAccount(deps, parent(60_000));
    await keepAccount(deps, parent(60 * 60_000));
    expect(fake.store.get('users/p1')?.closure).toBeUndefined();
    expect(stops).toEqual([
      ['sub_1', true],
      ['sub_1', false],
    ]);
    // Keeping an account that is not closing does nothing.
    await keepAccount(deps, parent(0));
    expect(stops).toHaveLength(2);
  });
});

function family() {
  const fake = new FakeFirestore();
  const s = fake.store;
  s.set('users/p1', { closure: { requestedAt: '2026-11-20T00:00:00.000Z', deleteAfter: '2026-12-20T00:00:00.000Z', planToResume: null } });
  s.set('users/p1/addresses/a1', { line1: '1 High St' });
  s.set('users/p1/voices/v1', { name: 'Mum' });
  s.set('users/p2', { closure: { requestedAt: '2026-12-20T00:00:00.000Z', deleteAfter: '2027-01-19T00:00:00.000Z', planToResume: null } });
  s.set('users/p3', {});
  s.set('children/mia', { ownerUid: 'p1', displayName: 'Mia' });
  s.set('children/other', { ownerUid: 'p3', displayName: 'Sam' });
  s.set('characters/c1', { ownerUid: 'p1', displayName: 'Rex' });
  s.set('stories/s1', { ownerUid: 'p1', childId: 'mia' });
  s.set('stories/s1/turns/0000', { role: 'ai' });
  s.set('manuscripts/m1', { ownerUid: 'p1' });
  s.set('books/b1', { ownerUid: 'p1', childId: 'mia' });
  s.set('jobs/j1', { ownerUid: 'p1' });
  s.set('asks/p1_mia_books', { ownerUid: 'p1' });
  s.set('entitlementLedgers/p1', { lots: [] });
  s.set('aiUsage/p1', { spent: 3 });
  s.set('tickets/t1', { parentUid: 'p1' });
  s.set('printOrders/po1', { ownerUid: 'p1', childId: 'mia', bookId: 'b1', renderId: 'r1', amountMinor: 1999, currency: 'GBP', shippingAddress: { name: 'A Parent' }, payment: { method: 'stripe' } });
  s.set('purchases/pu1', { ownerUid: 'p1', amountMinor: 499 });
  s.set('subscriptions/sub_1', { ownerUid: 'p1', status: 'active' });
  return fake;
}

function erasureDeps(fake: FakeFirestore) {
  const calls: string[] = [];
  const deps: ErasureDeps = {
    db: fake.asFirestore(),
    deletePrefix: async (prefix) => void calls.push(`files:${prefix}`),
    deleteAuthUser: async (uid) => void calls.push(`auth:${uid}`),
    deleteVoice: async (id) => void calls.push(`voice:${id}`),
    cancelPlans: async (uid) => void calls.push(`plans:${uid}`),
    purgeStyles: async (uid) => void calls.push(`styles:${uid}`),
    now: () => NOW,
  };
  return { deps, calls };
}

describe('deleting a closed account', () => {
  it('deletes the family and keeps its orders and payments without child data', async () => {
    const fake = family();
    const { deps, calls } = erasureDeps(fake);
    const result = await eraseFamily(deps, 'p1');

    const left = [...fake.store.keys()].sort();
    expect(left).toEqual(['children/other', 'printOrders/po1', 'purchases/pu1', 'subscriptions/sub_1', 'users/p2', 'users/p3']);
    expect(fake.store.get('printOrders/po1')).toEqual({
      ownerUid: 'p1',
      amountMinor: 1999,
      currency: 'GBP',
      shippingAddress: { name: 'A Parent' },
      payment: { method: 'stripe' },
      erasedAt: NOW.toISOString(),
    });
    expect(calls[0]).toBe('plans:p1');
    expect(calls).toEqual(
      expect.arrayContaining(['files:children/mia/', 'files:stories/s1/', 'files:books/b1/', 'files:users/p1/', 'voice:v1', 'styles:p1', 'auth:p1'])
    );
    expect(result.ordersKept).toBe(1);
    expect(result.deleted).toMatchObject({ children: 1, stories: 1, books: 1, voices: 1 });
  });

  it('the daily run deletes only accounts whose 30 days are over, and goes on after a failure', async () => {
    const fake = family();
    fake.store.set('users/p4', { closure: { requestedAt: '2026-11-01T00:00:00.000Z', deleteAfter: '2026-12-01T00:00:00.000Z', planToResume: null } });
    const { deps } = erasureDeps(fake);
    deps.deleteAuthUser = async (uid) => {
      if (uid === 'p4') throw new Error('auth down');
    };
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const run = await runClosures(deps);
    expect(run.due).toBe(2);
    expect(run.erased.map((e) => e.uid)).toEqual(['p1']);
    expect(run.failed).toEqual([{ uid: 'p4', error: 'auth down' }]);
    // p4 stays to be tried again tomorrow; p2 is still in its 30 days.
    expect(fake.store.has('users/p4')).toBe(true);
    expect(fake.store.has('users/p2')).toBe(true);
    expect(fake.store.has('users/p1')).toBe(false);
  });
});
