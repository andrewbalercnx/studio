import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Firestore } from 'firebase-admin/firestore';
import { CURRENT_ATTESTATION_VERSION, checkStyle, type PersonalImageRightsInput } from '../../catalog';
import { InProcessDispatcher } from '../../jobs/dispatcher';
import { JobRegistry } from '../../jobs/registry';
import { JobRunner } from '../../jobs/runner';
import { recordingMailer } from '../../parent-email/testing';
import { FakeFirestore } from '../../testing/fake-firestore';
import type { VerifiedUser } from '../../http/auth';
import { GAVE_UP_REASON, cleanDescription, registerPersonalStyleJobs, verdictOf, type CheckOutput, type PersonalStyleJobDeps } from '../jobs';
import { listHeldPersonalStyles, readPersonalStyleImageAsAdmin, reviewPersonalStyle, type PersonalStyleReviewDeps } from '../review';
import {
  addPersonalStyleImage,
  createPersonalStyle,
  deletePersonalStyle,
  getPersonalStyle,
  readPersonalStyleSample,
  removePersonalStyleImage,
  submitPersonalStyle,
  type PersonalStyleDeps,
} from '../service';
import { seedFreePlan } from '../../testing/free-plan';

const user = (uid: string): VerifiedUser => ({ uid, email: null, claims: { uid } as unknown as VerifiedUser['claims'] });
const p1 = user('p1');
const p2 = user('p2');
const admin = user('admin1');

/** A PNG whose last byte names the picture, so the fake model can tell them apart. */
const png = (tag: number) => `data:image/png;base64,${Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, tag]).toString('base64')}`;
const CLEAN = 1;
const POSSIBLE = 2;
const CLEAR = 3;
const SAMPLE_PNG = png(9);
const rights = () => ({ origin: 'made-it', attestationVersion: CURRENT_ATTESTATION_VERSION, attested: true, source: {} }) as PersonalImageRightsInput;

const finding = (certainty: 'clear' | 'possible'): CheckOutput => ({ findings: [{ kind: 'character', name: 'A Famous Mouse', certainty }], summary: 'A drawing of a mouse' });

let db: Firestore;
let dispatcher: InProcessDispatcher;
let files: Map<string, { data: Buffer; contentType: string }>;
let deps: PersonalStyleDeps;
let reviewDeps: PersonalStyleReviewDeps;
let ai: { generateText: ReturnType<typeof vi.fn>; generateImage: ReturnType<typeof vi.fn> };
let sampleVerdict: 'clean' | 'possible';
let describeText: string;
let mailer: ReturnType<typeof recordingMailer>;

function tagOf(prompt: unknown): number {
  const parts = prompt as Array<{ media?: { url: string }; text?: string }>;
  const url = parts.find((part) => part.media)?.media?.url ?? '';
  return Buffer.from(url.split(',')[1] ?? '', 'base64').at(-1) ?? 0;
}

beforeEach(async () => {
  db = new FakeFirestore(() => Date.now()).asFirestore();
  await seedFreePlan(db);
  dispatcher = new InProcessDispatcher({ sleep: async () => undefined });
  files = new Map();
  sampleVerdict = 'clean';
  describeText = 'Thick wobbly crayon lines on white paper, bright primary colours, simple round shapes.';
  const store = {
    async save(storagePath: string, data: Buffer, contentType: string) {
      files.set(storagePath, { data, contentType });
      return { storagePath, url: `gs://bucket/${storagePath}` };
    },
    async read(storagePath: string) {
      return files.get(storagePath) ?? null;
    },
    async delete(storagePath: string) {
      files.delete(storagePath);
    },
  };
  ai = {
    generateText: vi.fn(async (options: { purpose: string; prompt: unknown }) => {
      if (options.purpose === 'personalStyle.describe') return { text: describeText, output: null, model: { model: 'fake-text' } };
      const tag = tagOf(options.prompt);
      const output =
        tag === CLEAR ? finding('clear') : tag === POSSIBLE || (tag === 9 && sampleVerdict === 'possible') ? finding('possible') : { findings: [], summary: 'A crayon drawing' };
      return { text: '', output, model: { model: 'fake-vision' } };
    }),
    generateImage: vi.fn(async () => ({ mediaUrl: SAMPLE_PNG, text: '', model: { model: 'fake-image' } })),
  };
  mailer = recordingMailer({ p1: 'parent@family.test' });
  const jobDeps: PersonalStyleJobDeps = { ai: ai as unknown as PersonalStyleJobDeps['ai'], files: store, testMode: () => false, now: () => new Date(), mailer };
  const registry = registerPersonalStyleJobs(new JobRegistry(), async () => jobDeps);
  const runner = new JobRunner({ registry, dispatcher, db, retryDelayMs: () => 0 });
  deps = { db, files: store, runner, now: () => new Date(), enabledFor: async () => true, activeChildPersona: async () => null };
  reviewDeps = { db, files: store, runner, now: () => new Date(), mailer };
});

async function styleWith(...tags: number[]) {
  const style = await createPersonalStyle(deps, p1, { name: 'Crayons' });
  for (const tag of tags) await addPersonalStyleImage(deps, p1, style.styleId, { dataUrl: png(tag), rights: rights() });
  return style.styleId;
}

async function submitAndRun(styleId: string) {
  await submitPersonalStyle(deps, p1, styleId);
  await dispatcher.drain();
  return getPersonalStyle(deps, p1, styleId);
}

describe('the verdict rule', () => {
  it('refuses a clear finding, holds a possible one, passes none', () => {
    expect(verdictOf(finding('clear')).verdict).toBe('reject');
    expect(verdictOf(finding('possible')).verdict).toBe('hold');
    expect(verdictOf({ findings: [], summary: 'x' })).toEqual({ verdict: 'pass', reasons: [] });
    expect(verdictOf(finding('clear')).reasons[0]).toContain('A Famous Mouse');
  });

  it('refuses a description that names a style source', () => {
    expect(cleanDescription('Soft pencil, in the style of Someone Famous.')).toBeNull();
    expect(cleanDescription('  Soft   pencil lines. ')).toBe('Soft pencil lines.');
  });
});

describe('submit', () => {
  it('needs a draft with a picture', async () => {
    const empty = await styleWith();
    await expect(submitPersonalStyle(deps, p1, empty)).rejects.toMatchObject({ status: 409, code: 'NO_IMAGES' });
    const styleId = await styleWith(CLEAN);
    await expect(submitPersonalStyle(deps, p2, styleId)).rejects.toMatchObject({ status: 404 });
  });

  it('clean pictures: checked, described, sample drawn and checked, then ready and usable in a Book', async () => {
    const styleId = await styleWith(CLEAN, CLEAN);
    const before = await getPersonalStyle(deps, p1, styleId);
    expect(before.canSubmit).toBe(true);
    const style = await submitAndRun(styleId);
    expect(style.status).toBe('ready');
    expect(mailer.sent.map((m) => m.subject)).toEqual(['Your picture style "Crayons" is ready']);
    expect(style.images.every((image) => image.check?.verdict === 'pass')).toBe(true);
    expect(style.samplePath).toBe(`/api/personal-styles/${styleId}/sample`);
    expect((await readPersonalStyleSample(deps, p1, styleId)).contentType).toBe('image/png');
    // 2 picture checks, 1 describe, 1 sample check.
    expect(ai.generateText).toHaveBeenCalledTimes(4);
    expect(ai.generateImage).toHaveBeenCalledTimes(1);
    const usable = await checkStyle(db, styleId, 'p1');
    expect(usable).toMatchObject({ ok: true });
    expect((await checkStyle(db, styleId, 'p2')).ok).toBe(false);
    const raw = (await db.collection('personalStyles').doc(styleId).get()).data()!;
    expect(raw.stylePrompt).toBe(describeText);
    expect(raw.submission).toBe(1);
  });

  it('a clear hit sends it back to draft with the reason on the picture; removing it allows a new submit', async () => {
    const styleId = await styleWith(CLEAN, CLEAR);
    const style = await submitAndRun(styleId);
    expect(style.status).toBe('draft');
    expect(style.statusReason).toContain("One picture can't be used");
    const bad = style.images.find((image) => image.check?.verdict === 'reject')!;
    expect(bad.check!.reasons[0]).toContain('A Famous Mouse');
    expect(style.canSubmit).toBe(false);
    await expect(submitPersonalStyle(deps, p1, styleId)).rejects.toMatchObject({ code: 'IMAGES_REFUSED' });
    expect(ai.generateImage).not.toHaveBeenCalled();

    await removePersonalStyleImage(deps, p1, styleId, bad.imageId);
    ai.generateText.mockClear();
    const again = await submitAndRun(styleId);
    expect(again.status).toBe('ready');
    // The clean picture kept its pass: only describe and the sample check ran.
    expect(ai.generateText).toHaveBeenCalledTimes(2);
  });

  it('a description naming a style source is retried, then the Style goes back to draft to submit again', async () => {
    describeText = 'Bold lines in the style of a famous studio.';
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const styleId = await styleWith(CLEAN);
    const style = await submitAndRun(styleId);
    expect(style.status).toBe('draft');
    expect(style.statusReason).toBe(GAVE_UP_REASON);
    expect(style.canSubmit).toBe(true);
    expect(ai.generateImage).not.toHaveBeenCalled();
    expect((await checkStyle(db, styleId, 'p1')).ok).toBe(false);
  });

  it('a job for an old submission writes nothing once the Style is deleted', async () => {
    const styleId = await styleWith(CLEAN);
    await submitPersonalStyle(deps, p1, styleId);
    await deletePersonalStyle(deps, p1, styleId);
    await dispatcher.drain();
    const raw = (await db.collection('personalStyles').doc(styleId).get()).data()!;
    expect(raw.status).toBe('deleted');
    expect(raw.stylePrompt).toBeNull();
    expect([...files.keys()]).toEqual([]);
  });
});

describe('admin review', () => {
  it('holds a possible hit for an admin, who approves it; then the Style is made', async () => {
    const styleId = await styleWith(CLEAN, POSSIBLE);
    const held = await submitAndRun(styleId);
    expect(held.status).toBe('held');
    expect(ai.generateImage).not.toHaveBeenCalled();

    const queue = await listHeldPersonalStyles(reviewDeps);
    expect(queue.count).toBe(1);
    const entry = queue.styles[0];
    expect(entry).toMatchObject({ styleId, ownerUid: 'p1', holdStage: 'pictures', sample: null });
    const heldPicture = entry.pictures.find((picture) => picture.needsDecision)!;
    expect(heldPicture.check).toMatchObject({ verdict: 'hold', summary: 'A drawing of a mouse' });
    expect(heldPicture.originLabel).toBe('I made it myself');
    expect((await readPersonalStyleImageAsAdmin(reviewDeps, styleId, heldPicture.imageId)).contentType).toBe('image/png');

    await expect(reviewPersonalStyle(reviewDeps, admin, styleId, {})).rejects.toMatchObject({ code: 'DECISIONS_MISSING' });
    const result = await reviewPersonalStyle(reviewDeps, admin, styleId, { images: [{ imageId: heldPicture.imageId, decision: 'approve' }] });
    expect(result.outcome).toBe('making');
    expect(mailer.sent).toEqual([]); // held, then making: nothing to tell yet
    await dispatcher.drain();
    const style = await getPersonalStyle(deps, p1, styleId);
    expect(style.status).toBe('ready');
    expect(mailer.sent.map((m) => m.subject)).toEqual(['Your picture style "Crayons" is ready']);
    const raw = (await db.collection('personalStyles').doc(styleId).get()).data()!;
    expect(raw.reviews).toHaveLength(1);
    expect(raw.reviews[0]).toMatchObject({ stage: 'pictures', decision: 'approve', reviewedBy: 'admin1' });
    expect(raw.images.find((image: { id: string }) => image.id === heldPicture.imageId).check).toMatchObject({ verdict: 'pass', reviewedBy: 'admin1' });
    await expect(reviewPersonalStyle(reviewDeps, admin, styleId, { decision: 'approve' })).rejects.toMatchObject({ status: 409, code: 'STYLE_NOT_HELD' });
  });

  it('an admin refusing a held picture sends the Style back to draft with the reason', async () => {
    const styleId = await styleWith(POSSIBLE);
    await submitAndRun(styleId);
    const [entry] = (await listHeldPersonalStyles(reviewDeps)).styles;
    const result = await reviewPersonalStyle(reviewDeps, admin, styleId, {
      images: [{ imageId: entry.pictures[0].imageId, decision: 'reject' }],
      reason: 'This is a character from a TV show.',
    });
    expect(result.outcome).toBe('draft');
    expect(mailer.sent).toHaveLength(1);
    expect(mailer.sent[0]).toMatchObject({ to: 'parent@family.test', subject: 'Your picture style "Crayons" needs a change' });
    const style = await getPersonalStyle(deps, p1, styleId);
    expect(style.status).toBe('draft');
    expect(style.images[0].check).toMatchObject({ verdict: 'reject' });
    expect(style.images[0].check!.reasons).toContain('This is a character from a TV show.');
  });

  it('a doubtful sample is held; approving makes it ready, refusing deletes the sample and returns to draft', async () => {
    sampleVerdict = 'possible';
    const styleId = await styleWith(CLEAN);
    const held = await submitAndRun(styleId);
    expect(held.status).toBe('held');
    const [entry] = (await listHeldPersonalStyles(reviewDeps)).styles;
    expect(entry.holdStage).toBe('sample');
    expect(entry.sample).toMatchObject({ stylePrompt: describeText, previewPath: `/api/admin/personal-styles/${styleId}/sample` });
    expect(entry.pictures.some((picture) => picture.needsDecision)).toBe(false);
    await expect(reviewPersonalStyle(reviewDeps, admin, styleId, {})).rejects.toMatchObject({ code: 'DECISION_MISSING' });

    const refused = await reviewPersonalStyle(reviewDeps, admin, styleId, { decision: 'reject', reason: 'It looks like a famous mouse' });
    expect(refused.outcome).toBe('draft');
    expect(refused.style.statusReason).toContain('famous mouse');
    expect(refused.style.samplePath).toBeNull();
    expect([...files.keys()].some((path) => path.includes('/sample-'))).toBe(false);

    const again = await submitAndRun(styleId);
    expect(again.status).toBe('held');
    const approved = await reviewPersonalStyle(reviewDeps, admin, styleId, { decision: 'approve' });
    expect(approved.outcome).toBe('ready');
    expect((await checkStyle(db, styleId, 'p1')).ok).toBe(true);
  });
});
