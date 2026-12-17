/**
 * Making a waiting animation in Admin (purchasing phase 3d): an admin describes a character, and
 *
 *   POST /api/admin/waiting-animations/generate ─▶ waitingAnimation.make (ai-image)
 *        draws the character from the description, stores the still, starts a video render
 *        └▶ waitingAnimation.check, every 30 s up to ~15 min, until the video is ready
 *
 * The same video model and dance prompt as the child's own dance (`likeness.animate`). The library
 * document says `generating` until the video is stored (`ready`, with its `url`), or `failed` with
 * the reason. Parents only ever see ready ones (`toItem` needs a `url`). TEST_MODE stores the
 * fixture picture as the animation without calling a model.
 */
import { FieldValue, type DocumentData } from 'firebase-admin/firestore';
import { TEST_MODE_IMAGE_DATA_URL } from '@/lib/test-mode';
import type { AIHarness } from '../ai/harness';
import { decodeMedia, extensionFor, type BlobStore, type FetchImage } from '../books/media';
import type { VideoHandle, VideoProvider } from '../characters/animation';
import { ANIMATE_CHECK_EVERY_MS, ANIMATE_FIRST_CHECK_MS, ANIMATE_MAX_CHECKS } from '../characters/likeness-jobs';
import type { WithId } from '../data/repository';
import type { Job } from '../data/schemas/job';
import { JobFailure, type JobContext, type JobRegistry, type JobSpec } from '../jobs/registry';
import { toJobError } from '../jobs/runner';
import { WAITING_ANIMATIONS, readyPlacement } from './service';

export const WAITING_ANIMATION_JOB_KINDS = {
  make: 'waitingAnimation.make',
  check: 'waitingAnimation.check',
} as const;

export type WaitingAnimationJobDeps = {
  ai: Pick<AIHarness, 'generateImage' | 'call'>;
  blobs: BlobStore;
  fetchImage: FetchImage;
  testMode: () => boolean;
  video: VideoProvider;
};

type Input = { animationId: string; render?: string; handle?: VideoHandle; check?: number };

/** The still the video starts from: the admin's description as a picture-book character. */
export function characterPrompt(description: string): string {
  return [
    `A cute, friendly cartoon character for a children's picture-book app: ${description.trim()}.`,
    'Full body, centred, facing the viewer, with space around it, on a plain soft pastel background.',
    'Bright simple shapes and gentle colours, suitable for children aged 3 to 8.',
    'No words, letters, numbers or logos anywhere in the picture.',
  ].join(' ');
}

export function makeSpec(animationId: string, ownerUid: string): JobSpec {
  return {
    kind: WAITING_ANIMATION_JOB_KINDS.make,
    ownerUid,
    target: { collection: WAITING_ANIMATIONS, id: animationId },
    input: { animationId },
    idempotencyKey: `${WAITING_ANIMATION_JOB_KINDS.make}:${animationId}`,
  };
}

function checkSpec(animationId: string, ownerUid: string, render: string, handle: VideoHandle, check: number): JobSpec {
  return {
    kind: WAITING_ANIMATION_JOB_KINDS.check,
    ownerUid,
    target: { collection: WAITING_ANIMATIONS, id: animationId },
    input: { animationId, render, handle, check },
    idempotencyKey: `${WAITING_ANIMATION_JOB_KINDS.check}:${animationId}:${render}:${check}`,
    delayMs: check === 1 ? ANIMATE_FIRST_CHECK_MS : ANIMATE_CHECK_EVERY_MS,
  };
}

function isFinalAttempt(job: WithId<Job>, error: unknown): boolean {
  return !toJobError(error).retryable || job.attempt >= job.maxAttempts;
}

async function store(deps: WaitingAnimationJobDeps, ctx: JobContext, id: string, part: string, data: Buffer, contentType: string) {
  const ext = contentType === 'video/mp4' ? 'mp4' : extensionFor(contentType);
  return deps.blobs.save(`${WAITING_ANIMATIONS}/${id}/${part}-${ctx.job.jobId}-${ctx.job.attempt}.${ext}`, data, contentType, { waitingAnimationId: id });
}

/** Mark the animation ready with its file; the first ready one becomes the default. */
async function finish(ctx: JobContext, id: string, stored: { url: string; storagePath: string }, contentType: string): Promise<void> {
  const { isDefault } = await readyPlacement(ctx.db);
  await ctx.db.collection(WAITING_ANIMATIONS).doc(id).update({
    status: 'ready',
    url: stored.url,
    storagePath: stored.storagePath,
    contentType,
    isDefault,
    active: true,
    error: null,
    updatedAt: FieldValue.serverTimestamp(),
  });
}

async function fail(ctx: JobContext, id: string, message: string): Promise<void> {
  await ctx.db.collection(WAITING_ANIMATIONS).doc(id).update({ status: 'failed', error: message, updatedAt: FieldValue.serverTimestamp() });
}

/** Load the animation; null when it was deleted or is no longer being made. */
async function generating(ctx: JobContext, id: string): Promise<DocumentData | null> {
  const snap = await ctx.db.collection(WAITING_ANIMATIONS).doc(id).get();
  const data = snap.exists ? snap.data()! : null;
  return data && data.status === 'generating' ? data : null;
}

/** Run one step; on the last attempt, a failure is written on the animation for the admin to see. */
function handler(getDeps: () => Promise<WaitingAnimationJobDeps>, work: (ctx: JobContext, deps: WaitingAnimationJobDeps, data: DocumentData, input: Input) => Promise<void>) {
  return async (ctx: JobContext) => {
    const input = ctx.job.input as Input;
    const data = await generating(ctx, input.animationId);
    if (!data) return;
    const deps = await getDeps();
    try {
      await work(ctx, deps, data, input);
    } catch (error) {
      if (isFinalAttempt(ctx.job, error)) await fail(ctx, input.animationId, (error as Error)?.message ?? String(error));
      throw error;
    }
  };
}

/** Draw the character (once; a retry reuses the still) and start the video render. */
const make = (getDeps: () => Promise<WaitingAnimationJobDeps>) =>
  handler(getDeps, async (ctx, deps, data, input) => {
    const id = input.animationId;
    if (deps.testMode()) {
      const { contentType, data: bytes } = await decodeMedia(TEST_MODE_IMAGE_DATA_URL);
      const stored = await store(deps, ctx, id, 'still', bytes, contentType);
      await ctx.db.collection(WAITING_ANIMATIONS).doc(id).update({ stillUrl: stored.url, stillPath: stored.storagePath });
      await finish(ctx, id, stored, contentType);
      return;
    }
    let stillUrl = typeof data.stillUrl === 'string' ? data.stillUrl : null;
    if (!stillUrl) {
      const { mediaUrl } = await deps.ai.generateImage({
        purpose: 'likeness.avatar',
        flowName: 'waitingAnimation.still',
        ownerUid: ctx.job.ownerUid,
        prompt: characterPrompt(String(data.prompt ?? data.name ?? '')),
        config: { imageConfig: { aspectRatio: '1:1' } },
      });
      const { contentType, data: bytes } = await decodeMedia(mediaUrl);
      const stored = await store(deps, ctx, id, 'still', bytes, contentType);
      stillUrl = stored.url;
      await ctx.db.collection(WAITING_ANIMATIONS).doc(id).update({ stillUrl, stillPath: stored.storagePath, updatedAt: FieldValue.serverTimestamp() });
    }
    const imageUrl = stillUrl;
    const { result: handle } = await deps.ai.call({
      purpose: 'likeness.animate',
      flowName: 'waitingAnimation.animate',
      ownerUid: ctx.job.ownerUid,
      logPrompt: `Animate the waiting animation "${String(data.name ?? '')}"`,
      run: (model) =>
        deps.video.submit({
          model: model.model,
          imageUrl,
          image: async () => {
            const image = await deps.fetchImage(imageUrl);
            if (!image) throw new JobFailure('STILL_UNREADABLE', 'The drawn character could not be fetched', { retryable: true });
            const { contentType, data: bytes } = await decodeMedia(image);
            return { bytes, contentType };
          },
        }),
    });
    await ctx.enqueue([checkSpec(id, ctx.job.ownerUid, ctx.job.jobId, handle, 1)]);
  });

/** Look at the render once: store the video, check again later, or give up. */
const check = (getDeps: () => Promise<WaitingAnimationJobDeps>) =>
  handler(getDeps, async (ctx, deps, _data, input) => {
    const id = input.animationId;
    const count = input.check ?? 1;
    const result = await deps.video.check(input.handle!);
    if (result.state === 'done') {
      const stored = await store(deps, ctx, id, 'video', result.video.bytes, result.video.contentType);
      await finish(ctx, id, stored, result.video.contentType);
      return;
    }
    if (result.state === 'failed') {
      await fail(ctx, id, `The video could not be made: ${result.message}`);
      return;
    }
    if (count >= ANIMATE_MAX_CHECKS) {
      await fail(ctx, id, `The video was still rendering after ${count} checks`);
      return;
    }
    await ctx.enqueue([checkSpec(id, ctx.job.ownerUid, input.render!, input.handle!, count + 1)]);
  });

export function registerWaitingAnimationJobs(registry: JobRegistry, getDeps: () => Promise<WaitingAnimationJobDeps>): JobRegistry {
  return registry
    .register({ kind: WAITING_ANIMATION_JOB_KINDS.make, queue: 'ai-image', maxAttempts: 2, run: make(getDeps) })
    .register({ kind: WAITING_ANIMATION_JOB_KINDS.check, queue: 'ai-image', maxAttempts: 3, run: check(getDeps) });
}

let defaults: WaitingAnimationJobDeps | null = null;

/** Production dependencies: the shared AI harness, Firebase Storage, env TEST_MODE and video keys. */
export async function defaultWaitingAnimationJobDeps(): Promise<WaitingAnimationJobDeps> {
  if (defaults) return defaults;
  const [{ getAIHarness }, { isTestMode }, media, { videoProvider }] = await Promise.all([
    import('../ai/harness'),
    import('@/lib/test-mode'),
    import('../books/media'),
    import('../characters/animation'),
  ]);
  defaults = {
    ai: getAIHarness(),
    blobs: media.firebaseBlobStore,
    fetchImage: media.fetchImageAsDataUri,
    testMode: () => isTestMode(),
    video: videoProvider({ falKey: process.env.FAL_KEY?.trim() || undefined, geminiKey: process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || undefined }),
  };
  return defaults;
}
