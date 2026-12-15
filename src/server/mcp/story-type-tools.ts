/**
 * MCP tools for authoring story types. Each wraps the one write path
 * (`src/server/catalog/story-type-authoring.ts`), so the schema, history,
 * stale-write check and role check are the same as on the admin page.
 *
 * Live content is protected by the server, not by the client's hints:
 * - a new story type is always a draft;
 * - status changes only through `set_story_type_status`, and going live
 *   needs a judged story test of the current version, then a confirm;
 * - replacing or restoring a live type shows what changes and needs a confirm,
 *   and is refused without a judged test of the new content (a draft played
 *   inline under the same id with the same content counts); the rule itself
 *   is in the write path (../catalog/story-type-tested.ts), the previews only
 *   say so early;
 * - music costs AI money: the estimate is shown and confirmed first.
 */
import { z } from 'zod';
import {
  authoredPartOf,
  storyTypeAuthoredSchema,
  STORY_TYPE_STATUSES,
  type StoryTypeAuthored,
  type StoryTypeStored,
} from '@/lib/story-type-schema';
import {
  listStoryTypeHistory,
  listStoryTypeSummaries,
  parseAuthoredStoryType,
  patchStoryType,
  putStoryType,
  readStoryType,
  readStoryTypeVersion,
  storyTypeVersion,
  STORY_TYPE_ID,
  type StoryTypeCaller,
} from '../catalog/story-type-authoring';
import { generateStoryTypeMusic, MUSIC_DEFAULT_MS, MUSIC_MAX_MS, MUSIC_MIN_MS } from '../catalog/story-type-music';
import { judgedTestsOf, listStoryTests } from '../creation/eval/story-tests';
import { storedStoryTypeHash, storyTypeContentHash } from '../catalog/story-type-tested';
import { ConflictError } from '../errors';
import type { McpTool, ToolContext } from './tools';

/** ElevenLabs music, priced conservatively (reseller rate) until it is in the AI price table. */
export const MUSIC_USD_PER_MINUTE = 0.8;

const storyTypeId = z.string().regex(STORY_TYPE_ID, 'lowercase letters, digits, - and _ (up to 64)');
const version = z
  .string()
  .datetime()
  .describe('The version you read (get_story_type `version`); the change is refused if the story type changed since.');
/** The authored document as a tool argument: clients see the schema's fields and limits; errors name each wrong field. */
const authoredArg = storyTypeAuthoredSchema.describe(
  'The whole story type in the authored shape (as get_story_type returns it), every field as it should be after the change.'
);

function callerOf(ctx: ToolContext): StoryTypeCaller {
  return { kind: 'mcp', uid: ctx.principal.uid, isAdmin: ctx.principal.isAdmin, isWriter: ctx.principal.isWriter };
}

function musicOf(doc: StoryTypeStored): Record<string, unknown> {
  const music = doc.backgroundMusic;
  return {
    prompt: music?.prompt ?? null,
    hasTrack: typeof music?.audioUrl === 'string' && music.audioUrl.length > 0,
    durationMs: music?.durationMs ?? null,
    generation: music?.generation?.status ?? null,
  };
}

/** Top-level and prompt-config fields whose value differs, for a confirm preview. */
export function changedFields(before: StoryTypeAuthored, after: StoryTypeAuthored): string[] {
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
  const changed: string[] = [];
  for (const key of [...keys].sort()) {
    const a = (before as Record<string, unknown>)[key];
    const b = (after as Record<string, unknown>)[key];
    if (key === 'promptConfig' && a && b) {
      const inner = new Set([...Object.keys(a as object), ...Object.keys(b as object)]);
      for (const field of [...inner].sort()) {
        if (JSON.stringify((a as Record<string, unknown>)[field]) !== JSON.stringify((b as Record<string, unknown>)[field])) {
          changed.push(`promptConfig.${field}`);
        }
      }
    } else if (JSON.stringify(a) !== JSON.stringify(b)) {
      changed.push(key);
    }
  }
  return changed;
}

/** The authored document as it will be saved: the stored status always wins (status has its own tool). */
function withStatusOf(id: string, doc: StoryTypeAuthored, status: StoryTypeAuthored['status']): StoryTypeAuthored {
  return parseAuthoredStoryType(id, { ...doc, status });
}

function assertVersion(stored: StoryTypeStored, expected: string): void {
  if (storyTypeVersion(stored) !== new Date(expected).toISOString()) {
    throw new ConflictError('This story type changed since you read it; get it again and reapply your change', {
      code: 'STORY_TYPE_CHANGED',
      details: { current: storyTypeVersion(stored) },
    });
  }
}

/** Judged tests of a saved story type as it stands. */
async function judgedTestsNow(db: ToolContext['db'], stored: StoryTypeStored & { id: string }) {
  return judgedTestsOf(db, stored.id, { hash: storedStoryTypeHash(stored), version: storyTypeVersion(stored) });
}

/** Judged tests of a document about to replace a live type; none refuses at the preview, as the save would. */
async function testsBeforeLiveSave(db: ToolContext['db'], id: string, next: Record<string, unknown>) {
  const tests = await judgedTestsOf(db, id, { hash: storyTypeContentHash(next), version: null });
  if (tests.length === 0) {
    throw new ConflictError(
      'A live story type needs a judged story test of exactly this content: play it as a draft under this id (start_story_test with storyType), judge it, then save the same document',
      { code: 'NOT_TESTED' }
    );
  }
  return tests;
}

const listStoryTypes: McpTool<Record<string, never>> = {
  name: 'list_story_types',
  title: 'List story types',
  description:
    'Every story type: id, name, live or draft, ages, number of arc steps, whether its music track is ready, who last changed it and when, how many judged tests its current content has, and `warnings`: things the schema accepts that no longer work (placeholders and output formats the engine ignores, ages written for outside the band, a missing age bound, a long arc).',
  input: z.object({}).strict(),
  role: 'writer',
  gate: 'read',
  run: async ({ db }) => {
    const summaries = await listStoryTypeSummaries(db);
    const storyTypes = await Promise.all(
      summaries.map(async (summary) => {
        const judgedTests = (await judgedTestsNow(db, await readStoryType(db, summary.id))).length;
        return { ...summary, judgedTests };
      })
    );
    return { storyTypes };
  },
};

const getStoryType: McpTool<{ id: string }> = {
  name: 'get_story_type',
  title: 'Get a story type',
  description:
    'One story type: the authored document (`storyType`, the exact shape create and update take), its `version` (send it back when updating), its music, and its judged tests at this version.',
  input: z.object({ id: storyTypeId }).strict(),
  role: 'writer',
  gate: 'read',
  run: async ({ db }, { id }) => {
    const stored = await readStoryType(db, id);
    const current = storyTypeVersion(stored);
    return {
      id,
      version: current,
      storyType: authoredPartOf(stored),
      music: musicOf(stored),
      lastWrittenBy: stored.lastWrittenBy ?? null,
      judgedTestsAtThisVersion: await judgedTestsNow(db, stored),
    };
  },
};

const createStoryType: McpTool<{ id: string; storyType: StoryTypeAuthored }> = {
  name: 'create_story_type',
  title: 'Create a story type',
  description:
    'Saves a new story type as a draft (children never see a draft). Refuses an id that exists. The document is checked whole against the schema; errors name each wrong field; `summary.warnings` lists what saved but will not work as written. Test it with start_story_test before asking to set it live.',
  input: z.object({ id: storyTypeId, storyType: authoredArg }).strict(),
  role: 'writer',
  gate: 'write',
  run: async (ctx, { id, storyType }) => {
    const doc = withStatusOf(id, storyType, 'draft');
    const saved = await putStoryType(ctx.db, callerOf(ctx), id, { storyType: doc, replace: false });
    return { ...saved, version: saved.summary.updatedAt };
  },
};

const updateStoryType: McpTool<{ id: string; storyType: StoryTypeAuthored; ifVersion: string }> = {
  name: 'update_story_type',
  title: 'Update a story type',
  description:
    'Replaces a story type with a new authored document; the previous version goes to history. Keeps the current status (use set_story_type_status to change it) and the music track. Refused if the type changed since `ifVersion`. Changing a live type needs a judged test of the new content (play the document as a draft under this id with start_story_test, judge it, then send the same document; NOT_TESTED otherwise) and a confirm: the first call shows which fields change and those tests.',
  input: z.object({ id: storyTypeId, storyType: authoredArg, ifVersion: version }).strict(),
  role: 'writer',
  gate: 'confirm',
  confirmIf: async ({ db }, { id }) => (await readStoryType(db, id)).status === 'live',
  preview: async ({ db }, { id, storyType, ifVersion }) => {
    const stored = await readStoryType(db, id);
    assertVersion(stored, ifVersion);
    const next = withStatusOf(id, storyType, stored.status);
    const tests = await testsBeforeLiveSave(db, id, next as unknown as Record<string, unknown>);
    return { id, status: 'live', changes: changedFields(authoredPartOf(stored), next), judgedTestsOfThisContent: tests, note: 'Children get the new version straight away.' };
  },
  run: async (ctx, { id, storyType, ifVersion }) => {
    const stored = await readStoryType(ctx.db, id);
    const doc = withStatusOf(id, storyType, stored.status);
    const saved = await putStoryType(ctx.db, callerOf(ctx), id, { storyType: doc, replace: true, ifUpdatedAt: ifVersion });
    return { ...saved, version: saved.summary.updatedAt, changes: changedFields(authoredPartOf(stored), doc) };
  },
};

const storyTypeHistory: McpTool<{ id: string }> = {
  name: 'story_type_history',
  title: 'Story type history',
  description: 'Earlier versions of a story type, newest first: when each was replaced and by whom. Use with restore_story_type_version.',
  input: z.object({ id: storyTypeId }).strict(),
  role: 'writer',
  gate: 'read',
  run: async ({ db }, { id }) => ({ id, versions: await listStoryTypeHistory(db, id) }),
};

const restoreStoryTypeVersion: McpTool<{ id: string; versionId: string; ifVersion: string }> = {
  name: 'restore_story_type_version',
  title: 'Restore a story type version',
  description:
    'Brings back an earlier version (from story_type_history) as the current one; the version it replaces goes to history, so a restore can itself be undone. Keeps the current status and music track. Restoring over a live type needs a judged test of the restored content (NOT_TESTED otherwise) and a confirm.',
  input: z.object({ id: storyTypeId, versionId: z.string().min(1).max(64), ifVersion: version }).strict(),
  role: 'writer',
  gate: 'confirm',
  confirmIf: async ({ db }, { id }) => (await readStoryType(db, id)).status === 'live',
  preview: async ({ db }, { id, versionId, ifVersion }) => {
    const stored = await readStoryType(db, id);
    assertVersion(stored, ifVersion);
    const earlier = { ...authoredPartOf(await readStoryTypeVersion(db, id, versionId)), status: stored.status };
    const tests = await testsBeforeLiveSave(db, id, earlier as unknown as Record<string, unknown>);
    return { id, status: 'live', changes: changedFields(authoredPartOf(stored), earlier), judgedTestsOfThisContent: tests, note: 'Children get the restored version straight away.' };
  },
  run: async (ctx, { id, versionId, ifVersion }) => {
    const stored = await readStoryType(ctx.db, id);
    const earlier = { ...authoredPartOf(await readStoryTypeVersion(ctx.db, id, versionId)), status: stored.status };
    const saved = await putStoryType(ctx.db, callerOf(ctx), id, { storyType: earlier, replace: true, ifUpdatedAt: ifVersion });
    return { ...saved, version: saved.summary.updatedAt, restoredFrom: versionId };
  },
};

const setStoryTypeStatus: McpTool<{ id: string; status: StoryTypeAuthored['status'] }> = {
  name: 'set_story_type_status',
  title: 'Set a story type live or draft',
  description:
    'Live: children can choose it. Draft: hidden from children. Going live needs at least one judged story test (judge_story_test) of the current version, or of a draft with the same content played inline under this id, and a confirm. Taking a live type down also needs a confirm.',
  input: z.object({ id: storyTypeId, status: z.enum(STORY_TYPE_STATUSES) }).strict(),
  role: 'writer',
  gate: 'confirm',
  confirmIf: async ({ db }, { id, status }) => (await readStoryType(db, id)).status !== status,
  preview: async ({ db }, { id, status }) => {
    const stored = await readStoryType(db, id);
    const tests = await judgedTestsNow(db, stored);
    if (status === 'live' && tests.length === 0) {
      throw new ConflictError('Run and judge a story test of this version (start_story_test, then judge_story_test) before it goes live', {
        code: 'NOT_TESTED',
        details: { version: storyTypeVersion(stored) },
      });
    }
    return {
      id,
      name: stored.name,
      from: stored.status,
      to: status,
      ages: { from: stored.ageFrom, to: stored.ageTo },
      judgedTestsAtThisVersion: tests,
      note: status === 'live' ? 'Children of these ages can choose it straight away.' : 'Children stop seeing it straight away.',
    };
  },
  run: async (ctx, { id, status }) => {
    const stored = await readStoryType(ctx.db, id);
    if (stored.status === status) return { id, status, unchanged: true };
    const saved = await patchStoryType(ctx.db, callerOf(ctx), id, { status });
    return { ...saved, version: saved.summary.updatedAt };
  },
};

const generateMusic: McpTool<{ id: string; durationMs?: number }> = {
  name: 'generate_story_type_music',
  title: 'Generate story type music',
  description: `Composes the story type's background track from its saved backgroundMusic.prompt (ElevenLabs), replacing any track it has. ${MUSIC_MIN_MS / 1000}–${MUSIC_MAX_MS / 1000} seconds, default ${MUSIC_DEFAULT_MS / 1000}. Costs AI money: the first call shows the estimate, the confirm call composes it (about a minute).`,
  input: z.object({ id: storyTypeId, durationMs: z.number().int().min(MUSIC_MIN_MS).max(MUSIC_MAX_MS).optional() }).strict(),
  role: 'writer',
  gate: 'confirm',
  estimateUsd: async (_ctx, { durationMs }) => ((durationMs ?? MUSIC_DEFAULT_MS) / 60_000) * MUSIC_USD_PER_MINUTE,
  preview: async ({ db }, { id, durationMs }) => {
    const stored = await readStoryType(db, id);
    if (!stored.backgroundMusic?.prompt) {
      throw new ConflictError('Save a backgroundMusic.prompt on the story type first (update_story_type)', { code: 'NO_MUSIC_PROMPT' });
    }
    return { id, prompt: stored.backgroundMusic.prompt, seconds: (durationMs ?? MUSIC_DEFAULT_MS) / 1000, replacesTrack: musicOf(stored).hasTrack };
  },
  run: async (ctx, { id, durationMs }) =>
    generateStoryTypeMusic(await ctx.services.musicDeps(ctx.db), callerOf(ctx), id, durationMs ?? MUSIC_DEFAULT_MS),
};

const listTests: McpTool<{ id: string }> = {
  name: 'list_story_tests',
  title: 'List story tests',
  description: 'Story tests of a story type (saved or draft with this id), newest first: version tested, child, whether judged, and the judge scores, so a revision can be compared with the last.',
  input: z.object({ id: storyTypeId }).strict(),
  role: 'writer',
  gate: 'read',
  run: async ({ db }, { id }) => ({ id, tests: await listStoryTests(db, id) }),
};

export const storyTypeTools = [
  listStoryTypes,
  getStoryType,
  createStoryType,
  updateStoryType,
  storyTypeHistory,
  restoreStoryTypeVersion,
  setStoryTypeStatus,
  generateMusic,
  listTests,
];

