import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeFirestore } from '../../testing/fake-firestore';
import type { VerifiedUser } from '../../http/auth';
import { checkStyle, stylePrintRefusal } from '../../catalog';
import {
  findPersonalStyles,
  purgeFamilyPersonalStyles,
  removePersonalStyle,
  suspendPersonalStyle,
  unsuspendPersonalStyle,
  type ModerationDeps,
} from '../moderation';
import { deletePersonalStyle, type PersonalStyleDeps } from '../service';

const user = (uid: string): VerifiedUser => ({ uid, email: null, claims: { uid } as unknown as VerifiedUser['claims'] });
const admin = user('admin1');
const style = (ownerUid: string, status: string, id = 'ps_a') => ({
  ownerUid,
  name: 'Our crayons',
  status,
  submission: 1,
  stylePrompt: 'Wax crayon on paper.',
  sampleImageUrl: `gs://bucket/users/${ownerUid}/styles/${id}/sample.png`,
  sampleStoragePath: `users/${ownerUid}/styles/${id}/sample.png`,
  images: [
    {
      id: 'i1',
      url: `gs://bucket/users/${ownerUid}/styles/${id}/i1.png`,
      storagePath: `users/${ownerUid}/styles/${id}/i1.png`,
      uploadedAt: new Date(),
      source: { sourceUrl: null, licence: 'own-work', rightsHolder: null, attribution: null, notes: null },
      attestation: { textVersion: 'ps-attest-v0-draft', origin: 'made-it', uid: ownerUid, acceptedAt: new Date('2026-12-13T10:00:00Z') },
      check: { verdict: 'pass', reasons: [], model: 'm', checkedAt: new Date() },
    },
  ],
  createdAt: new Date('2026-12-13T09:00:00Z'),
});

let fake: FakeFirestore;
let deps: ModerationDeps;
let deleted: string[];
let sent: Array<{ to: string; subject: string; html: string }>;

beforeEach(() => {
  fake = new FakeFirestore();
  deleted = [];
  sent = [];
  deps = {
    db: fake.asFirestore(),
    files: { save: async () => ({ url: '', storagePath: '' }), read: async () => null, delete: async (path) => void deleted.push(path) },
    runner: { enqueueInTransaction: async () => ({ jobs: [], dispatch: async () => undefined }) },
    now: () => new Date('2026-12-14T09:00:00Z'),
    sendEmail: async (message) => void sent.push(message),
    emailOf: async (uid) => (uid === 'p1' ? 'parent@family.test' : null),
    baseUrl: 'https://app.test',
  };
  fake.store.set('personalStyles/ps_a', style('p1', 'ready'));
  fake.store.set('personalStyles/ps_b', style('p1', 'draft', 'ps_b'));
  fake.store.set('personalStyles/ps_other', style('p2', 'ready', 'ps_other'));
  fake.store.set('books/bk_1', { ownerUid: 'p1', styleId: 'ps_a', storyId: 's1' });
  fake.store.set('contentReports/r1', { status: 'open', name: 'Rights Co', email: 'claims@rights.test', styleIds: [] });
});

const doc = (path: string) => fake.store.get(path) as Record<string, any>;

describe('suspending a Style (objective 4: a takedown stops use in one action)', () => {
  it('stops Books, redraws and prints at once, tells the family, logs who and why, and links the report', async () => {
    const result = await suspendPersonalStyle(deps, admin, 'ps_a', { reason: 'report', note: 'Claim from Rights Co', reportId: 'r1' });
    expect(result.notified).toBe(true);
    expect(result.style).toMatchObject({ status: 'suspended', canSuspend: false, canUnsuspend: true, bookCount: 1 });
    expect(doc('personalStyles/ps_a')).toMatchObject({ status: 'suspended', suspendedFrom: 'ready', submission: 2 });
    expect(doc('personalStyles/ps_a').statusReason).toMatch(/may belong to them.*can't make new books/);
    expect(doc('personalStyles/ps_a').audit).toEqual([
      expect.objectContaining({ action: 'suspend', by: 'admin1', role: 'admin', reason: 'Claim from Rights Co', reportId: 'r1' }),
    ]);
    expect(doc('contentReports/r1').styleIds).toEqual(['ps_a']);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ to: 'parent@family.test', subject: `We've paused your picture style "Our crayons"` });

    expect(await checkStyle(deps.db, 'ps_a', 'p1')).toEqual({ ok: false, code: 'STYLE_SUSPENDED' });
    expect(await stylePrintRefusal(deps.db, 'ps_a')).toBe('STYLE_SUSPENDED');
    // Files are kept while it is looked into.
    expect(deleted).toEqual([]);
  });

  it('refuses a Style that is already paused or deleted, and still suspends when no email can be sent', async () => {
    await suspendPersonalStyle(deps, admin, 'ps_a', { reason: 'check' });
    await expect(suspendPersonalStyle(deps, admin, 'ps_a', { reason: 'check' })).rejects.toMatchObject({ status: 409, code: 'STYLE_NOT_SUSPENDABLE' });
    deps.sendEmail = async () => {
      throw new Error('mail down');
    };
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const result = await suspendPersonalStyle(deps, admin, 'ps_other', { reason: 'check' });
    expect(result).toMatchObject({ notified: false, style: { status: 'suspended' } });
    await expect(suspendPersonalStyle(deps, admin, 'ps_none', { reason: 'check' })).rejects.toMatchObject({ status: 404 });
  });
});

describe('unsuspending', () => {
  it('returns a ready Style to ready and any other to draft, and logs it', async () => {
    await suspendPersonalStyle(deps, admin, 'ps_a', { reason: 'report' });
    await suspendPersonalStyle(deps, admin, 'ps_b', { reason: 'report' });
    expect((await unsuspendPersonalStyle(deps, admin, 'ps_a', { note: 'Family showed it is theirs' })).style.status).toBe('ready');
    expect((await unsuspendPersonalStyle(deps, admin, 'ps_b', {})).style.status).toBe('draft');
    expect(doc('personalStyles/ps_a')).toMatchObject({ statusReason: null, suspendedFrom: null });
    expect(doc('personalStyles/ps_a').audit.map((e: { action: string }) => e.action)).toEqual(['suspend', 'unsuspend']);
    expect(await checkStyle(deps.db, 'ps_a', 'p1')).toMatchObject({ ok: true });
    await expect(unsuspendPersonalStyle(deps, admin, 'ps_a', {})).rejects.toMatchObject({ status: 409, code: 'STYLE_NOT_SUSPENDED' });
  });
});

describe('removing and deleting (objective 5: no files left)', () => {
  it('deletes every file, keeps the rights record, and lets made Books still print', async () => {
    await suspendPersonalStyle(deps, admin, 'ps_a', { reason: 'report' });
    const result = await removePersonalStyle(deps, admin, 'ps_a', { note: 'Upheld', reportId: 'r1' });
    expect(result.filesDeleted).toBe(2);
    expect(deleted.sort()).toEqual(['users/p1/styles/ps_a/i1.png', 'users/p1/styles/ps_a/sample.png']);
    const stored = doc('personalStyles/ps_a');
    expect(stored).toMatchObject({ status: 'deleted', sampleStoragePath: null, sampleImageUrl: null, suspendedFrom: null });
    expect(stored.images[0]).toMatchObject({ url: null, storagePath: null, attestation: { origin: 'made-it', uid: 'p1' } });
    expect(stored.audit.map((e: { action: string }) => e.action)).toEqual(['suspend', 'remove']);
    expect(result.style.pictures[0]).toMatchObject({ previewPath: null, originLabel: 'I made it myself', statementVersion: 'ps-attest-v0-draft' });
    expect(await checkStyle(deps.db, 'ps_a', 'p1')).toEqual({ ok: false, code: 'STYLE_DELETED' });
    expect(await stylePrintRefusal(deps.db, 'ps_a')).toBeNull();
    await expect(removePersonalStyle(deps, admin, 'ps_a', {})).rejects.toMatchObject({ status: 409, code: 'STYLE_DELETED' });
  });

  it("records the parent's own delete in the same audit trail", async () => {
    const parentDeps: PersonalStyleDeps = { ...deps, enabledFor: async () => true, activeChildPersona: async () => null };
    await deletePersonalStyle(parentDeps, user('p1'), 'ps_b');
    expect(doc('personalStyles/ps_b').audit).toEqual([expect.objectContaining({ action: 'delete', by: 'p1', role: 'parent' })]);
  });

  it("purges one family's Styles and no one else's", async () => {
    const result = await purgeFamilyPersonalStyles(deps, admin, 'p1', 'Erasure request');
    expect(result).toEqual({ ownerUid: 'p1', deleted: 2, filesDeleted: 4 });
    expect(doc('personalStyles/ps_a').status).toBe('deleted');
    expect(doc('personalStyles/ps_b').audit).toEqual([expect.objectContaining({ action: 'purge', reason: 'Erasure request' })]);
    expect(doc('personalStyles/ps_other').status).toBe('ready');
    expect((await purgeFamilyPersonalStyles(deps, admin, 'p1', null)).deleted).toBe(0);
  });
});

describe('finding a Style', () => {
  it('by Style id, by a Book made in it, by family, and the suspended ones by default', async () => {
    expect((await findPersonalStyles(deps, 'ps_a')).styles.map((s) => s.styleId)).toEqual(['ps_a']);
    expect((await findPersonalStyles(deps, 'bk_1')).styles.map((s) => s.styleId)).toEqual(['ps_a']);
    expect((await findPersonalStyles(deps, 'p1')).styles.map((s) => s.styleId).sort()).toEqual(['ps_a', 'ps_b']);
    expect((await findPersonalStyles(deps, 'nobody')).styles).toEqual([]);
    expect((await findPersonalStyles(deps, null)).styles).toEqual([]);
    await suspendPersonalStyle(deps, admin, 'ps_other', { reason: 'check' });
    expect((await findPersonalStyles(deps, '')).styles.map((s) => s.styleId)).toEqual(['ps_other']);
  });
});
