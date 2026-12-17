import { describe, expect, it, vi } from 'vitest';
import { Timestamp } from 'firebase-admin/firestore';
import { FakeFirestore } from '../../testing/fake-firestore';
import { runDigest } from '../digest';
import { emailParent, getEmailPrefs, setEmailPrefs } from '../mailer';
import { recordingMailer } from '../testing';

const NOW = new Date('2026-12-17T07:00:00Z');
const at = (iso: string) => Timestamp.fromDate(new Date(iso));
const later = (hours: number) => new Date(NOW.getTime() + hours * 60 * 60 * 1000);

function family(prefs: Record<string, boolean>) {
  const fake = new FakeFirestore();
  fake.store.set('users/p1', { emailPrefs: prefs });
  fake.store.set('users/p2', {}); // never switched anything on
  fake.store.set('children/mia', { ownerUid: 'p1', displayName: 'Mia', likes: [], dislikes: [], likeness: { photos: [] } });
  fake.store.set('children/noah', { ownerUid: 'p1', displayName: 'Noah', likes: [], dislikes: [], likeness: { photos: [] } });
  fake.store.set('entitlementLedgers/p1', {
    lots: [
      { id: 'b', component: 'storybook_allowance', quantity: 5, spent: 2, childId: null, source: 'grant' },
      { id: 's', component: 'story_allowance', quantity: 5, spent: 1, childId: null, source: 'grant' },
    ],
  });
  const book = (id: string, title: string, created: string, extra: Record<string, unknown> = {}) => {
    fake.store.set(`manuscripts/m_${id}`, { ownerUid: 'p1', storyId: 's1', childId: 'mia', form: 'picture_book', readingLevel: 'early', length: 1, density: 'low', status: 'ready', title, createdAt: at(created), updatedAt: at(created) });
    fake.store.set(`books/${id}`, { ownerUid: 'p1', childId: 'mia', storyId: 's1', manuscriptId: `m_${id}`, styleId: 'st', status: 'ready', checkedAt: null, createdAt: at(created), updatedAt: at(created), ...extra });
  };
  return { fake, db: fake.asFirestore(), book, mailer: recordingMailer({ p1: 'parent@family.test', p2: 'other@family.test' }) };
}

describe('email switches', () => {
  it('asks on, daily and weekly off until the parent turns them on; unknown switches refused', async () => {
    const { db } = family({});
    expect(await getEmailPrefs(db, 'p2')).toEqual({ asks: true, dailyBooks: false, weeklySummary: false });
    expect(await setEmailPrefs(db, 'p2', { weeklySummary: true })).toEqual({ asks: true, dailyBooks: false, weeklySummary: true });
    expect(await getEmailPrefs(db, 'p2')).toEqual({ asks: true, dailyBooks: false, weeklySummary: true });
    await expect(setEmailPrefs(db, 'p2', { marketing: true } as never)).rejects.toMatchObject({ status: 400, code: 'UNKNOWN_EMAIL_PREF' });
  });

  it('sends nothing when the switch is off or there is no address, and never fails the caller', async () => {
    const { db, mailer } = family({ asks: false });
    const build = () => ({ subject: 'Hello', html: '<p>Hi</p>' });
    expect(await emailParent(db, mailer, 'p1', build, 'asks')).toBe(false);
    expect(await emailParent(db, mailer, 'p3', build)).toBe(false);
    expect(await emailParent(db, mailer, 'p1', build)).toBe(true);
    mailer.send = async () => {
      throw new Error('mail down');
    };
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(await emailParent(db, mailer, 'p1', build)).toBe(false);
  });
});

describe('the daily books email', () => {
  it('names each book once, when it becomes ready to check, and only to families who asked', async () => {
    const { db, book, mailer } = family({ dailyBooks: true });
    book('b1', 'The Midnight Pond', '2026-12-16T10:00:00Z');
    book('b2', 'Checked already', '2026-12-16T11:00:00Z', { checkedAt: at('2026-12-16T12:00:00Z') });
    book('b3', 'Still drawing', '2026-12-16T12:00:00Z', { status: 'illustrating' });

    expect(await runDigest(db, mailer, 'daily', NOW)).toEqual({ period: 'daily', families: 1, sent: 1, skipped: 0 });
    expect(mailer.sent).toHaveLength(1);
    expect(mailer.sent[0]).toMatchObject({ to: 'parent@family.test', subject: '"The Midnight Pond" is ready to check' });
    expect(mailer.sent[0].html).toContain('Choose which emails you get');

    // A retried call the same day sends nothing.
    expect(await runDigest(db, mailer, 'daily', later(1))).toMatchObject({ sent: 0, skipped: 1 });

    // Next day: nothing new, nothing sent.
    expect(await runDigest(db, mailer, 'daily', later(24))).toMatchObject({ sent: 0 });

    // The book finished drawing: only it is named.
    book('b3', 'Still drawing', '2026-12-16T12:00:00Z');
    await runDigest(db, mailer, 'daily', later(48));
    expect(mailer.sent.map((m) => m.subject)).toEqual(['"The Midnight Pond" is ready to check', '"Still drawing" is ready to check']);
  });
});

describe('the weekly summary', () => {
  it("tells each child's week, the books to check and the plan, and skips a quiet week", async () => {
    const { fake, db, book, mailer } = family({ weeklySummary: true });
    expect(await runDigest(db, mailer, 'weekly', NOW)).toMatchObject({ families: 1, sent: 0, skipped: 1 });

    fake.store.set('stories/s1', { ownerUid: 'p1', childId: 'mia', status: 'complete', schemaVersion: 2, createdAt: at('2026-12-15T10:00:00Z') });
    fake.store.set('stories/s0', { ownerUid: 'p1', childId: 'noah', status: 'complete', schemaVersion: 2, createdAt: at('2026-11-01T10:00:00Z') });
    book('b1', 'The Midnight Pond', '2026-12-16T10:00:00Z');
    await runDigest(db, mailer, 'weekly', NOW);
    expect(mailer.sent).toHaveLength(1);
    const html = mailer.sent[0].html;
    expect(mailer.sent[0].subject).toBe('Your week on StoryPic');
    expect(html).toContain('Mia: 1 story, 1 book');
    expect(html).toContain('Noah: 0 stories, 0 books');
    expect(html).toContain('1 book is waiting for you to check.');
    expect(html).toContain('Your plan has 3 books and 4 stories left.');

    expect(await runDigest(db, mailer, 'weekly', later(24))).toMatchObject({ sent: 0, skipped: 1 });
  });
});
