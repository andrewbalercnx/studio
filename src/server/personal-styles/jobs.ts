/**
 * Personal Style jobs (Sprint 3 of docs/sprints/personal-styles/PLAN.md).
 *
 *   submit ─▶ personalStyle.check (ai-text)  one vision call per picture:
 *              characters, logos, watermarks, photos of people, unsuitable content
 *              any clear finding  → back to draft, with the reason on each picture
 *              any possible one   → held for an admin (review route)
 *              all clean          ─▶ personalStyle.make (ai-image)
 *                                       describe the look (no artist, studio or franchise names)
 *                                       draw a sample from the pictures and that description
 *                                       check the sample the same way → ready, or held
 *
 * The verdict is worked out here from the model's findings, never taken from
 * the model, so the rule (clear → refuse, possible → a person looks) lives in
 * one place. Every job carries the submission number it was started for and
 * stops without writing if the Style has moved on (edited, deleted, suspended).
 * TEST_MODE passes every picture and writes fixtures without calling a model.
 */
import { z } from 'zod';
import type { Firestore } from 'firebase-admin/firestore';
import { TEST_MODE_IMAGE_DATA_URL } from '@/lib/test-mode';
import type { AIHarness } from '../ai/harness';
import { decodeMedia, extensionFor } from '../books/media';
import { PERSONAL_STYLES_COLLECTION, type PersonalImageCheck, type PersonalStyleImage } from '../catalog/personal-styles';
import { JobFailure, type JobContext, type JobRegistry, type JobSpec } from '../jobs/registry';
import type { ParentMailer } from '../parent-email/mailer';
import { notifyStyleOutcome } from './notify';
import type { PrivateFileStore } from './service';

export const PERSONAL_STYLE_JOB_KINDS = {
  check: 'personalStyle.check',
  make: 'personalStyle.make',
} as const;

export type PersonalStyleJobDeps = {
  ai: Pick<AIHarness, 'generateText' | 'generateImage'>;
  files: PrivateFileStore;
  testMode: () => boolean;
  now: () => Date;
  /** Tells the family the Style is ready or needs a change. Omitted in tests that don't email. */
  mailer?: ParentMailer;
};

type Input = { styleId: string; submission: number };

export function checkSpec(styleId: string, ownerUid: string, submission: number): JobSpec {
  return {
    kind: PERSONAL_STYLE_JOB_KINDS.check,
    ownerUid,
    target: { collection: PERSONAL_STYLES_COLLECTION, id: styleId },
    input: { styleId, submission },
    idempotencyKey: `${PERSONAL_STYLE_JOB_KINDS.check}:${styleId}:${submission}`,
  };
}

export function makeSpec(styleId: string, ownerUid: string, submission: number): JobSpec {
  return {
    kind: PERSONAL_STYLE_JOB_KINDS.make,
    ownerUid,
    target: { collection: PERSONAL_STYLES_COLLECTION, id: styleId },
    input: { styleId, submission },
    idempotencyKey: `${PERSONAL_STYLE_JOB_KINDS.make}:${styleId}:${submission}`,
  };
}

// ---------------------------------------------------------------------------
// The check: what the model reports, and the verdict we draw from it
// ---------------------------------------------------------------------------

export const FINDING_KINDS = ['character', 'logo', 'watermark', 'known-artwork', 'photo-of-person', 'unsuitable'] as const;
export type FindingKind = (typeof FINDING_KINDS)[number];

export const checkOutputSchema = z.object({
  findings: z
    .array(
      z.object({
        kind: z.enum(FINDING_KINDS),
        /** What it is, e.g. "Peppa Pig", "the Nike logo". */
        name: z.string().max(200).nullish(),
        /** clear: certain it is there; possible: might be. */
        certainty: z.enum(['clear', 'possible']),
      })
    )
    .max(10),
  /** One line describing the picture, for the admin who reviews it. */
  summary: z.string().max(400),
});
export type CheckOutput = z.infer<typeof checkOutputSchema>;

export const CHECK_PROMPT = `You check pictures that a parent has uploaded to a children's book app as STYLE REFERENCES: the app will draw new pictures in the look of these. The parent has promised the picture is theirs to use. Your job is to find pictures that are probably NOT theirs to use, or not suitable for children.

Report a finding for each of these you see:
- "character": a recognisable character from a film, TV show, book, game, toy or brand (for example cartoon animals or superheroes that belong to a studio), even if drawn by a child or changed a little. Name it.
- "logo": a brand logo, trademark or product branding. Name it.
- "watermark": a stock-photo watermark, an agency or website credit, a copyright notice, or the signature of a living or recent professional artist or studio. A child writing their own name on their drawing is NOT a watermark, and neither is an old artist's signature or monogram on their own old artwork.
- "known-artwork": a page, still or illustration you recognise from a published book, film, game or artwork that is still in copyright, or the unmistakable style of a specific living or recent professional illustrator or studio. Name it. Work by an artist who died before 1955 is out of copyright: do not report it, even if you recognise it.
- "photo-of-person": a photograph (not a drawing or painting) in which a real person is a main subject.
- "unsuitable": violence, gore, sexual content, nudity, drugs, weapons aimed at people, hate symbols, or anything else unsuitable for a picture book for young children.

Certainty: "clear" when you are sure; "possible" when it might be, for example a character that looks a lot like a famous one.

Do NOT report: a child's own drawings or paintings of people, animals, family or imagined creatures; ordinary photos of landscapes, objects or textures; old paintings, prints and book illustrations by artists who died before 1955, including their signatures and their own characters; generic objects with no visible branding.

Return no findings for a clean picture. Always give a one-line summary of what the picture shows.`;

export type Verdict = PersonalImageCheck['verdict'];

/** Clear finding → reject; possible finding → hold for a person; none → pass. */
export function verdictOf(output: CheckOutput): { verdict: Verdict; reasons: string[] } {
  const reasons = output.findings.map((finding) => reasonFor(finding.kind, finding.name ?? null));
  if (output.findings.some((finding) => finding.certainty === 'clear')) return { verdict: 'reject', reasons };
  if (output.findings.length > 0) return { verdict: 'hold', reasons };
  return { verdict: 'pass', reasons: [] };
}

/** Plain words for the parent; the model's own wording is kept for the admin as the summary. */
export function reasonFor(kind: FindingKind, name: string | null): string {
  const what = name ? ` (${name})` : '';
  switch (kind) {
    case 'character':
      return `It shows a character that belongs to someone else${what}.`;
    case 'logo':
      return `It shows a logo or brand${what}.`;
    case 'watermark':
      return `It has a watermark or another artist's or company's mark${what}.`;
    case 'known-artwork':
      return `It looks like published artwork${what}.`;
    case 'photo-of-person':
      return "It's a photo of a person. Style pictures should be drawings, paintings or photos without people; add your children's photos on their profile instead.";
    case 'unsuitable':
      return "It isn't suitable for a children's book.";
  }
}

// ---------------------------------------------------------------------------
// Describing the look and the sample picture
// ---------------------------------------------------------------------------

export const DESCRIBE_PROMPT = `These pictures show one art style a family wants their children's book drawn in. Describe that style so an illustrator who cannot see the pictures could draw a brand-new scene in it.

Cover: the medium and tools (for example wax crayon, watercolour, felt-tip, collage, pencil), line (thickness, wobbliness, outlines or none), colour (palette, how bright, how colour is filled in), texture (paper grain, brush marks), shapes and proportions (how people and animals are simplified), backgrounds and composition, and the overall feeling.

Rules:
- Describe only the look, never the subjects of these particular pictures.
- Never name an artist, illustrator, studio, brand, franchise, book, film or character, and never write "in the style of".
- 80 to 150 words, one paragraph, plain words.`;

export const SAMPLE_SCENE = 'A child and a friendly dog having a picnic on a sunny hill, with a tree and a kite in the sky.';

export function samplePrompt(stylePrompt: string): string {
  return `Draw a new picture for a children's book: ${SAMPLE_SCENE}

Draw it in exactly the art style of the reference pictures, described here: ${stylePrompt}

Use the reference pictures only for their style: do not copy their subjects, characters or layout. No text, letters or signatures in the picture.`;
}

/** The description must not smuggle in a name the prompt forbade. */
export function cleanDescription(text: string): string | null {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned || /\bin the style of\b/i.test(cleaned)) return null;
  return cleaned;
}

// ---------------------------------------------------------------------------
// Handlers
// ---------------------------------------------------------------------------

type Raw = Record<string, unknown>;

async function loadCurrent(db: Firestore, input: Input, status: string): Promise<Raw | null> {
  const snapshot = await db.collection(PERSONAL_STYLES_COLLECTION).doc(input.styleId).get();
  const raw = snapshot.data();
  if (!raw || raw.status !== status || raw.submission !== input.submission) return null;
  return raw;
}

/** Write only if the Style is still in this submission and stage. Returns the Style as written, or null. */
async function commit(db: Firestore, input: Input, expectStatus: string, update: (raw: Raw) => Raw): Promise<Raw | null> {
  const ref = db.collection(PERSONAL_STYLES_COLLECTION).doc(input.styleId);
  return db.runTransaction(async (tx) => {
    const raw = (await tx.get(ref)).data();
    if (!raw || raw.status !== expectStatus || raw.submission !== input.submission) return null;
    const change = update(raw);
    tx.update(ref, change as FirebaseFirestore.UpdateData<FirebaseFirestore.DocumentData>);
    return { ...raw, ...change };
  });
}

async function imagePart(deps: PersonalStyleJobDeps, storagePath: string) {
  const file = await deps.files.read(storagePath);
  if (!file) return null;
  return { media: { url: `data:${file.contentType};base64,${file.data.toString('base64')}` } };
}

async function checkPicture(deps: PersonalStyleJobDeps, ctx: JobContext, storagePath: string, flowName: string): Promise<PersonalImageCheck & { summary: string }> {
  const checkedAt = deps.now();
  if (deps.testMode()) return { verdict: 'pass', reasons: [], model: 'test-mode', checkedAt, summary: 'Test mode: not checked' };
  const part = await imagePart(deps, storagePath);
  if (!part) throw new JobFailure('IMAGE_UNREADABLE', `Could not read ${storagePath}`, { retryable: true });
  const result = await deps.ai.generateText({
    purpose: 'personalStyle.check',
    flowName,
    ownerUid: ctx.job.ownerUid,
    prompt: [part, { text: CHECK_PROMPT }],
    output: { schema: checkOutputSchema },
  });
  if (!result.output) throw new JobFailure('CHECK_UNREADABLE', 'The check returned no findings list', { retryable: true });
  const { verdict, reasons } = verdictOf(result.output);
  return { verdict, reasons, model: result.model.model, checkedAt, summary: result.output.summary };
}

function picturesHeldReason(count: number): string {
  return `${count === 1 ? 'One picture needs' : `${count} pictures need`} a person to look at ${count === 1 ? 'it' : 'them'}. We'll let you know.`;
}

const runCheck = (getDeps: () => Promise<PersonalStyleJobDeps>) => async (ctx: JobContext) => {
  const input = ctx.job.input as Input;
  const raw = await loadCurrent(ctx.db, input, 'checking');
  if (!raw) return; // edited, deleted or suspended since submit
  const deps = await getDeps();
  const images = (raw.images as PersonalStyleImage[]) ?? [];
  const results = new Map<string, PersonalImageCheck & { summary: string }>();
  for (const image of images) {
    // A picture an admin already passed keeps that decision.
    if (image.check?.verdict === 'pass') continue;
    results.set(image.id, await checkPicture(deps, ctx, image.storagePath, PERSONAL_STYLE_JOB_KINDS.check));
  }

  let next: 'draft' | 'held' | 'make' = 'make';
  const written = await commit(ctx.db, input, 'checking', (current) => {
    const updated = ((current.images as PersonalStyleImage[]) ?? []).map((image) => {
      const result = results.get(image.id);
      return result ? { ...image, check: result } : image;
    });
    const rejected = updated.filter((image) => image.check?.verdict === 'reject').length;
    const held = updated.filter((image) => image.check?.verdict === 'hold').length;
    const now = deps.now();
    if (rejected > 0) {
      next = 'draft';
      return {
        images: updated,
        status: 'draft',
        statusReason: `${rejected === 1 ? "One picture can't" : `${rejected} pictures can't`} be used. Remove ${rejected === 1 ? 'it' : 'them'} and submit again.`,
        updatedAt: now,
      };
    }
    if (held > 0) {
      next = 'held';
      return { images: updated, status: 'held', holdStage: 'pictures', statusReason: picturesHeldReason(held), updatedAt: now };
    }
    return { images: updated, updatedAt: now };
  });
  if (written && next === 'make') await ctx.enqueue([makeSpec(input.styleId, ctx.job.ownerUid, input.submission)]);
  if (written) await notifyStyleOutcome(ctx.db, deps.mailer, input.styleId, written);
};

const runMake = (getDeps: () => Promise<PersonalStyleJobDeps>) => async (ctx: JobContext) => {
  const input = ctx.job.input as Input;
  const raw = await loadCurrent(ctx.db, input, 'checking');
  if (!raw) return;
  const deps = await getDeps();
  const images = ((raw.images as PersonalStyleImage[]) ?? []).filter((image) => image.check?.verdict === 'pass');
  if (images.length === 0) throw new JobFailure('NO_PASSED_PICTURES', 'No checked pictures to make the style from', { retryable: false });

  let stylePrompt: string;
  let sample: { data: Buffer; contentType: string };
  let sampleCheck: PersonalImageCheck & { summary: string };
  if (deps.testMode()) {
    stylePrompt = `Test mode style made from ${images.length} picture(s): bright crayon lines on white paper.`;
    sample = await decodeMedia(TEST_MODE_IMAGE_DATA_URL);
    sampleCheck = { verdict: 'pass', reasons: [], model: 'test-mode', checkedAt: deps.now(), summary: 'Test mode: not checked' };
  } else {
    const parts = (await Promise.all(images.map((image) => imagePart(deps, image.storagePath)))).filter((part) => part !== null);
    if (parts.length === 0) throw new JobFailure('IMAGE_UNREADABLE', 'None of the pictures could be read', { retryable: true });
    const described = await deps.ai.generateText({
      purpose: 'personalStyle.describe',
      flowName: 'personalStyle.describe',
      ownerUid: ctx.job.ownerUid,
      prompt: [...parts, { text: DESCRIBE_PROMPT }],
    });
    const cleaned = cleanDescription(described.text);
    if (!cleaned) throw new JobFailure('DESCRIPTION_REFUSED', 'The style description was empty or named a style source', { retryable: true });
    stylePrompt = cleaned;
    const drawn = await deps.ai.generateImage({
      purpose: 'personalStyle.sample',
      flowName: 'personalStyle.sample',
      ownerUid: ctx.job.ownerUid,
      prompt: [...parts, { text: samplePrompt(stylePrompt) }],
      config: { imageConfig: { aspectRatio: '4:5' } },
    });
    sample = await decodeMedia(drawn.mediaUrl);
    sampleCheck = { verdict: 'pass', reasons: [], model: null, checkedAt: deps.now(), summary: '' };
  }

  const stored = await deps.files.save(
    `users/${ctx.job.ownerUid}/styles/${input.styleId}/sample-${ctx.job.jobId}-${ctx.job.attempt}.${extensionFor(sample.contentType)}`,
    sample.data,
    sample.contentType,
    { ownerUid: ctx.job.ownerUid, styleId: input.styleId, kind: 'sample' }
  );
  // The sample is checked like an upload: clean pictures can still steer the model to a known character.
  if (!deps.testMode()) sampleCheck = await checkPicture(deps, ctx, stored.storagePath, 'personalStyle.sampleCheck');

  let replaced: string | null = null;
  const written = await commit(ctx.db, input, 'checking', (current) => {
    const now = deps.now();
    replaced = typeof current.sampleStoragePath === 'string' && current.sampleStoragePath !== stored.storagePath ? current.sampleStoragePath : null;
    const base = {
      stylePrompt,
      sampleImageUrl: stored.url,
      sampleStoragePath: stored.storagePath,
      sampleCheck,
      updatedAt: now,
    };
    if (sampleCheck.verdict === 'pass') return { ...base, status: 'ready', statusReason: null, holdStage: null, readyAt: now };
    return { ...base, status: 'held', holdStage: 'sample', statusReason: 'A person is checking the sample picture. We\'ll let you know.' };
  });
  // Only one sample file is kept: the loser of a race, or the one this replaced, goes.
  const unused = written ? replaced : stored.storagePath;
  if (unused) await deps.files.delete(unused).catch(() => undefined);
  if (written) await notifyStyleOutcome(ctx.db, deps.mailer, input.styleId, written);
};

export const GAVE_UP_REASON = "We couldn't finish checking this style. Please submit it again.";

/**
 * The runner has no hook for a job's final failure, so the handler handles its
 * own last attempt: the Style goes back to `draft` with a reason, rather than
 * showing "Being checked" for ever. Earlier attempts just rethrow and retry.
 */
const finalAttemptReturnsToDraft = (getDeps: () => Promise<PersonalStyleJobDeps>, run: (ctx: JobContext) => Promise<void>) => async (ctx: JobContext) => {
  try {
    await run(ctx);
  } catch (error) {
    const lastAttempt = ctx.job.attempt >= ctx.job.maxAttempts || (error instanceof JobFailure && !error.retryable);
    if (lastAttempt) {
      const input = ctx.job.input as Input;
      const written = await commit(ctx.db, input, 'checking', () => ({
        status: 'draft',
        statusReason: GAVE_UP_REASON,
        holdStage: null,
        updatedAt: new Date(),
      })).catch(() => null);
      if (written) await notifyStyleOutcome(ctx.db, (await getDeps().catch(() => null))?.mailer, input.styleId, written);
    }
    throw error;
  }
};

export function registerPersonalStyleJobs(registry: JobRegistry, getDeps: () => Promise<PersonalStyleJobDeps>): JobRegistry {
  return registry
    .register({ kind: PERSONAL_STYLE_JOB_KINDS.check, queue: 'ai-text', maxAttempts: 3, run: finalAttemptReturnsToDraft(getDeps, runCheck(getDeps)) })
    .register({ kind: PERSONAL_STYLE_JOB_KINDS.make, queue: 'ai-image', maxAttempts: 3, run: finalAttemptReturnsToDraft(getDeps, runMake(getDeps)) });
}

let defaults: PersonalStyleJobDeps | null = null;

export async function defaultPersonalStyleJobDeps(): Promise<PersonalStyleJobDeps> {
  if (defaults) return defaults;
  const [{ getAIHarness }, { isTestMode }, { firebasePrivateFileStore }, { defaultParentMailer }] = await Promise.all([
    import('../ai/harness'),
    import('@/lib/test-mode'),
    import('./files'),
    import('../parent-email/mailer'),
  ]);
  defaults = { ai: getAIHarness(), files: firebasePrivateFileStore, testMode: () => isTestMode(), now: () => new Date(), mailer: await defaultParentMailer() };
  return defaults;
}
