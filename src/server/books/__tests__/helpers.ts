/**
 * Test bench for the Book pipeline: in-memory Firestore, the real job runner
 * with the in-process dispatcher, and fakes for AI, Storage, image fetching
 * and TTS. Not a test file itself.
 */
import { vi } from 'vitest';
import { Timestamp, type Firestore } from 'firebase-admin/firestore';
import { InProcessDispatcher } from '../../jobs/dispatcher';
import { JobRegistry } from '../../jobs/registry';
import { JobRunner } from '../../jobs/runner';
import type { VerifiedUser } from '../../http/auth';
import { FakeFirestore } from '../../testing/fake-firestore';
import type { BookJobDeps } from '../deps';
import { registerBookJobs } from '../jobs';
import { registerPrintJobs, type RenderJobDeps } from '../../print/jobs';
import { registerOrderJobs } from '../../orders/jobs';
import { FakeMixamGateway } from '../../orders/mixam';
import type { BookServiceDeps } from '../service';
import type { PaginationOutput } from '../pagination';
import { CONTINUITY_PROMPT_TITLE, type ContinuityOutput } from '../continuity';
import type { ConfigDefinition } from '../../config/config-service';
import { seedFreePlan } from '../../testing/free-plan';

export const PNG_DATA_URL = 'data:image/png;base64,iVBORw0KGgo=';
/** A real 1×1 PNG, for the PDF renderer (pdf-lib parses what it embeds). */
export const PNG_1X1 = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

export function user(uid: string, claims: Record<string, unknown> = {}): VerifiedUser {
  return { uid, email: null, claims: { uid, ...claims } as unknown as VerifiedUser['claims'] };
}

/** A model response with `count` pages, Emma and Rex on each, a garden then a kitchen. */
export function paginationResponse(count: number): PaginationOutput {
  return {
    pages: Array.from({ length: count }, (_, i) => ({
      pageNumber: i + 1,
      text: `$$c1$$ and $$ch1$$ play on page ${i + 1}. [giggles] They laugh.`,
      actors: ['c1', 'ch1'],
      imageScene: {
        locationKey: i < count / 2 ? 'garden' : 'kitchen',
        locationDescription: i === 0 ? 'a sunny garden with tall sunflowers' : i === Math.ceil(count / 2) ? 'a cosy yellow kitchen' : '',
        actors: [
          { id: 'c1', action: `jumping over $$ch1$$ (page ${i + 1})` },
          { id: 'ch1', action: 'wagging happily' },
        ],
        atmosphere: 'bright morning light',
        sceneTag: i < count / 2 ? 'outdoor-day' : 'not-a-tag',
      },
    })),
    cover: {
      locationKey: 'garden',
      locationDescription: 'the sunflower garden at golden hour',
      actors: [{ id: 'ch1', action: 'leaping into the air' }],
      atmosphere: 'Cover composition: wide shot',
      sceneTag: 'outdoor-day',
    },
  };
}

/** A continuity plan for `count` pages: one garden, one season, the day passing to evening. */
export function continuityResponse(count: number): ContinuityOutput {
  return {
    setting: { season: 'late spring', timeline: 'one day, morning to evening', tone: 'sunny and playful', feelingArc: 'playful all day, sleepy at the end' },
    locations: [
      { key: 'garden', description: 'a walled garden: a blue gate on the left, a tall sunflower bed along the back wall, a stone birdbath in the middle' },
      { key: 'kitchen', description: 'a cosy yellow kitchen: a round oak table, a red kettle on the stove, a window over the sink' },
    ],
    pages: Array.from({ length: count }, (_, i) => ({
      pageNumber: i + 1,
      locationKey: i < count / 2 ? 'garden' : 'kitchen',
      timeOfDay: i === count - 1 ? 'evening' : 'morning',
      season: 'late spring',
      weather: 'clear and still',
      lighting: i === count - 1 ? 'warm lamplight' : 'soft sun from the right',
      feeling: i === count - 1 ? 'sleepy and content' : 'playful',
      notes: i === 1 ? 'Same garden as page 1: the blue gate and the birdbath' : '',
    })),
    // Emma is dressed once, from page 1; Rex is left to the cast sheet.
    wardrobe: [{ castId: 'c1', fromPage: 1, outfit: 'a yellow sundress and red sandals' }],
    cover: { locationKey: 'garden', timeOfDay: 'golden hour', weather: 'clear', lighting: 'warm low sun' },
  };
}

export type Bench = {
  fake: FakeFirestore;
  db: Firestore;
  dispatcher: InProcessDispatcher;
  runner: JobRunner;
  deps: BookJobDeps;
  services: BookServiceDeps;
  ai: {
    generateText: ReturnType<typeof vi.fn>;
    generateImage: ReturnType<typeof vi.fn>;
    call: ReturnType<typeof vi.fn>;
  };
  fetched: string[];
  saved: Map<string, { contentType: string; size: number }>;
  tts: ReturnType<typeof vi.fn>;
  testMode: { on: boolean };
  mixam: FakeMixamGateway;
  drain: () => Promise<void>;
};

export function createBench(): Bench {
  const fake = new FakeFirestore(() => Date.now());
  const db = fake.asFirestore();
  const dispatcher = new InProcessDispatcher({ sleep: async () => undefined });
  const fetched: string[] = [];
  const saved = new Map<string, { contentType: string; size: number }>();
  const testMode = { on: false };

  const ai = {
    generateText: vi.fn(async (options: { prompt: string }) => {
      if (String(options.prompt).startsWith(CONTINUITY_PROMPT_TITLE)) {
        const pages = /1 to (\d+):/.exec(String(options.prompt));
        return { text: '', output: continuityResponse(pages ? Number(pages[1]) : 12), model: {}, usage: null, attempts: 1 };
      }
      const match = /EXACTLY (\d+) pages/.exec(String(options.prompt));
      return { text: '', output: paginationResponse(match ? Number(match[1]) : 12), model: {}, usage: null, attempts: 1 };
    }),
    generateImage: vi.fn(async () => ({ mediaUrl: PNG_DATA_URL, text: '', model: {}, attempts: 1 })),
    call: vi.fn(async (options: { run: (model: unknown) => Promise<unknown> }) => {
      const model = { purpose: 'narration', model: 'elevenlabs/eleven_v3', kind: 'tts', source: 'default' };
      return { result: await options.run(model), model, attempts: 1 };
    }),
  };
  const tts = vi.fn(async () => Buffer.from('mp3'));

  const deps: BookJobDeps = {
    ai: ai as unknown as BookJobDeps['ai'],
    blobs: {
      async save(storagePath, data, contentType) {
        saved.set(storagePath, { contentType, size: data.length });
        return { storagePath, url: `https://storage.test/${storagePath}` };
      },
    },
    fetchImage: async (url) => {
      fetched.push(url);
      return `data:image/png;base64,${Buffer.from(url).toString('base64')}`;
    },
    tts: tts as unknown as BookJobDeps['tts'],
    config: { get: async <S extends ConfigDefinition>(definition: S) => definition.defaults } as BookJobDeps['config'],
    testMode: () => testMode.on,
    now: () => new Date('2026-10-29T12:00:00Z'),
  };

  const printDeps: RenderJobDeps = {
    blobs: deps.blobs,
    fetchImage: async (url) => {
      fetched.push(url);
      return url.includes('missing') ? null : { bytes: new Uint8Array(PNG_1X1), type: 'png' };
    },
  };
  const mixam = new FakeMixamGateway();
  const registry = registerOrderJobs(
    registerPrintJobs(registerBookJobs(new JobRegistry(), async () => deps), async () => printDeps),
    async () => ({ mixam: async () => mixam, now: () => new Date('2026-10-29T12:00:00Z') })
  );
  const runner = new JobRunner({ registry, dispatcher, db, retryDelayMs: () => 0 });
  return {
    fake,
    db,
    dispatcher,
    runner,
    deps,
    services: { db, runner, now: () => new Date('2026-10-29T12:00:00Z') },
    ai,
    fetched,
    saved,
    tts,
    testMode,
    mixam,
    drain: () => dispatcher.drain(),
  };
}

/** A complete target Story (slice 5.3 shape) owned by p1 for child c1. */
export function completeStory(input: { text: string; castIds?: string[]; title?: string | null; synopsis?: string | null; ownerUid?: string; childId?: string }) {
  const ownerUid = input.ownerUid ?? 'p1';
  const childId = input.childId ?? 'c1';
  const stamp = Timestamp.fromMillis(0);
  return {
    schemaVersion: 2,
    ownerUid,
    childId,
    modeId: 'wizard',
    storyTypeId: null,
    cast: [
      { castId: childId, ref: { kind: 'child', id: childId }, role: 'hero', addedBy: 'setup' },
      ...(input.castIds ?? []).map((id) => ({ castId: id, ref: { kind: 'character', id }, role: 'supporting', addedBy: 'ai' })),
    ],
    status: 'complete',
    text: input.text,
    title: input.title ?? null,
    synopsis: input.synopsis ?? null,
    titleHint: null,
    modeState: {},
    turnCount: 2,
    pendingTurn: null,
    idempotencyKey: null,
    finishJobId: null,
    finishRuns: 1,
    allowance: null,
    error: null,
    completedAt: stamp,
    hiddenAt: null,
    createdAt: stamp,
    updatedAt: stamp,
  };
}

/** A family (p1) with a child, a pet without photos, another family's character, a Form and a Style. */
export async function seed(db: Firestore): Promise<void> {
  await seedFreePlan(db);
  await db.collection('stories').doc('s1').set(
    completeStory({
      // The story the pagination fixture (`paginationResponse`) cuts into pages: page text is the story's own.
      text: `[[cast:c1]] found [[cast:ch1]] in the garden. [[cast:stranger1234567890]] waved. They had a lovely day. ${Array.from({ length: 12 }, (_, i) => `[[cast:c1]] and [[cast:ch1]] play on page ${i + 1}. [giggles] They laugh.`).join(' ')}`,
      castIds: ['ch1', 'stranger1234567890'],
      synopsis: 'Emma and Rex have a lovely day.',
      title: 'The Big Day',
    })
  );
  await db.collection('children').doc('c1').set({
    ownerUid: 'p1',
    displayName: 'Emma',
    namePronunciation: 'EM-uh',
    photos: ['https://img.test/c1-photo.jpg', 'https://picsum.photos/seed/c1/400'],
    likeness: {
      appearance: 'curly red hair, green eyes',
      portrait: 'https://img.test/portrait-c1.png',
      photos: ['https://img.test/c1-photo.jpg', 'https://picsum.photos/seed/c1/400'],
      avatar: 'https://picsum.photos/seed/c1/200',
    },
    preferredVoiceId: 'voice-emma',
  });
  await db.collection('characters').doc('ch1').set({
    ownerUid: 'p1',
    displayName: 'Rex',
    type: 'Pet',
    description: 'a scruffy terrier',
    photos: [],
    likeness: { avatar: 'https://picsum.photos/seed/rex/200' },
  });
  await db.collection('characters').doc('stranger1234567890').set({
    ownerUid: 'p2',
    displayName: 'Stranger',
    photos: ['https://img.test/stranger.jpg'],
  });
  await db.collection('storyOutputTypes').doc('picture').set({
    name: 'Picture book',
    status: 'live',
    category: 'picture_book',
    layoutHints: { pageCount: 12, textDensity: 'low' },
    paginationPrompt: 'Make it bouncy.',
  });
  await db.collection('storyOutputTypes').doc('poem').set({ name: 'Poem', status: 'live', category: 'poem', layoutHints: { pageCount: 6 } });
  await db.collection('storyOutputTypes').doc('draft').set({ name: 'Draft', status: 'draft', category: 'picture_book' });
  await db.collection('imageStyles').doc('water').set({
    title: 'Watercolour',
    stylePrompt: 'soft watercolour',
    exampleImages: [{ url: 'https://img.test/style-1.png' }],
    sceneExemplars: { 'outdoor-day': { imageUrl: 'https://img.test/scene-outdoor.png', status: 'ready' } },
  });
  await db.collection('printLayouts').doc('tiny').set({ name: 'Tiny', leafWidth: 8, leafHeight: 8, pageConstraints: { maxPages: 20, pageMultiple: 4 } });
  await db.collection('printLayouts').doc('square').set({ name: 'Square', leafWidth: 8, leafHeight: 8, pageConstraints: { maxPages: 40, pageMultiple: 4 } });
}
