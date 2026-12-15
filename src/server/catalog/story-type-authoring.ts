/**
 * The one write path for `storyTypes`: the admin page (`/api/admin/story-types/**`),
 * the MCP tools (`src/server/mcp/story-type-tools.ts`) and the music route all
 * write through here.
 *
 * Guards, because these documents are live content children read:
 * - the caller must be a writer or an admin; checked here, so no route can
 *   skip it;
 * - a document is written whole and checked against the authored schema
 *   (`src/lib/story-type-schema.ts`), the shape the adventure engine reads;
 * - an existing story type is replaced only when the caller says `replace: true`,
 *   and its previous version is kept in `storyTypes/{id}/history` first;
 * - `ifUpdatedAt` refuses a replace when the document changed since the caller
 *   read it, so one editor never silently overwrites another;
 * - server-owned fields (the music track, `createdAt`) survive a replace;
 * - there is no delete: retiring a type is a status change (`draft`);
 * - a write that leaves a type live needs a judged story test of what it then
 *   says (`assertTestedForLive`, ./story-type-tested.ts).
 */
import { FieldValue, Timestamp, type Firestore } from 'firebase-admin/firestore';
import { z } from 'zod';
import type { StoryTypeSummary } from '@storypic/shared-types';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '../errors';
import { isAdmin, isPrivileged, type VerifiedUser } from '../http/auth';
import { STORY_TYPES_COLLECTION } from '../creation/story-types';
import { storyTypeWarnings } from './story-type-warnings';
import { assertTestedForLive, storedStoryTypeHash, storyTypeContentHash } from './story-type-tested';
import {
  STORY_TYPE_ID,
  storyTypeAuthoredSchema,
  storyTypeStoredSchema,
  type StoryTypeAuthored,
  type StoryTypeStored,
} from '@/lib/story-type-schema';

export { STORY_TYPE_ID };

/**
 * Who is writing: a signed-in user (must be a writer or admin) or an MCP
 * connection (roles read from the claim on this call).
 */
export type StoryTypeCaller =
  | { kind: 'user'; user: VerifiedUser }
  | { kind: 'mcp'; uid: string; isAdmin: boolean; isWriter: boolean };

/** Recorded as `lastWrittenBy` and `history.replacedBy`. */
export function authorOf(caller: StoryTypeCaller): string {
  switch (caller.kind) {
    case 'mcp':
      return `${caller.isAdmin ? 'admin' : 'writer'}:${caller.uid}`;
    case 'user':
      return `${isAdmin(caller.user) ? 'admin' : 'writer'}:${caller.user.uid}`;
  }
}

function assertMayWrite(caller: StoryTypeCaller): void {
  const allowed =
    (caller.kind === 'user' && isPrivileged(caller.user)) ||
    (caller.kind === 'mcp' && (caller.isAdmin || caller.isWriter));
  if (!allowed) throw new ForbiddenError('Writer access required');
}

/** A story type's version: its `updatedAt` as an ISO time, what `ifUpdatedAt` and story tests refer to. */
export function storyTypeVersion(doc: { updatedAt?: unknown }): string | null {
  return isoOf(doc.updatedAt);
}

export function assertStoryTypeId(id: string): string {
  if (!STORY_TYPE_ID.test(id)) throw new BadRequestError('Story type ids are lowercase letters, digits, - and _', { code: 'INVALID_ID' });
  return id;
}

export const putStoryTypeBodySchema = z
  .object({
    storyType: z.record(z.unknown()),
    /** Required to overwrite an existing story type; its previous version goes to history. */
    replace: z.boolean().default(false),
    /** The `updatedAt` the caller read (ISO time); a replace is refused when the document has changed since. */
    ifUpdatedAt: z.string().datetime().optional(),
  })
  .strict();

export const patchStoryTypeBodySchema = z
  .object({
    status: z.enum(['live', 'draft']).optional(),
    ageFrom: z.number().int().min(0).max(18).nullable().optional(),
    ageTo: z.number().int().min(0).max(18).nullable().optional(),
  })
  .strict()
  .refine((b) => Object.keys(b).length > 0, { message: 'Nothing to change' });

export type { StoryTypeSummary };

function isoOf(value: unknown): string | null {
  return value instanceof Timestamp ? value.toDate().toISOString() : null;
}

function invalid(issues: z.ZodIssue[] | Array<{ code: string; message: string; path: string[] }>): BadRequestError {
  return new BadRequestError('Invalid story type', { code: 'INVALID_STORY_TYPE', details: issues });
}

/** A stored document through the one schema; a document that does not parse is reported, not guessed at. */
export function parseStoredStoryType(id: string, raw: Record<string, unknown>): StoryTypeStored {
  const parsed = storyTypeStoredSchema.safeParse(raw);
  if (!parsed.success) {
    throw new ConflictError(`Story type ${id} is not in the expected shape`, { code: 'STORY_TYPE_MALFORMED', details: parsed.error.issues });
  }
  return parsed.data;
}

function summary(id: string, doc: StoryTypeStored): StoryTypeSummary {
  return {
    id,
    name: doc.name,
    status: doc.status,
    ageFrom: doc.ageFrom,
    ageTo: doc.ageTo,
    steps: doc.arcTemplate.steps.length,
    hasMusic: typeof doc.backgroundMusic?.audioUrl === 'string' && doc.backgroundMusic.audioUrl.length > 0,
    lastWrittenBy: doc.lastWrittenBy ?? null,
    updatedAt: isoOf(doc.updatedAt),
    warnings: storyTypeWarnings(doc),
  };
}

/** The authored document a writer sends, checked whole. Accepts an `id` that matches the path (as files in docs/ carry it). */
export function parseAuthoredStoryType(id: string, raw: Record<string, unknown>): StoryTypeAuthored {
  const { id: bodyId, ...rest } = raw;
  if (bodyId !== undefined && bodyId !== id) throw new ConflictError('The body id does not match the path', { code: 'ID_MISMATCH' });
  const parsed = storyTypeAuthoredSchema.safeParse(rest);
  if (!parsed.success) throw invalid(parsed.error.issues);
  return parsed.data;
}

/** Every story type in the expected shape; one that is not is logged and left out (the engine leaves it out too). */
export async function listStoryTypeSummaries(db: Firestore): Promise<StoryTypeSummary[]> {
  const snapshot = await db.collection(STORY_TYPES_COLLECTION).get();
  return snapshot.docs
    .flatMap((doc) => {
      const parsed = storyTypeStoredSchema.safeParse(doc.data());
      if (!parsed.success) {
        console.warn(`[story-type-authoring] ${doc.id} is not in the story type shape`);
        return [];
      }
      return [summary(doc.id, parsed.data)];
    })
    .sort((a, b) => (a.ageFrom ?? 0) - (b.ageFrom ?? 0) || a.name.localeCompare(b.name));
}

export async function readStoryType(db: Firestore, id: string): Promise<StoryTypeStored & { id: string }> {
  const doc = await db.collection(STORY_TYPES_COLLECTION).doc(assertStoryTypeId(id)).get();
  if (!doc.exists) throw new NotFoundError('Story type not found', { code: 'STORY_TYPE_NOT_FOUND' });
  return { id, ...parseStoredStoryType(id, doc.data() ?? {}) };
}

/** The server-owned music track of an existing document (everything under `backgroundMusic` but the prompt). */
function trackOf(existing: Record<string, unknown> | undefined): Record<string, unknown> {
  const music = existing?.backgroundMusic;
  if (!music || typeof music !== 'object') return {};
  const { prompt: _p, ...track } = music as Record<string, unknown>;
  return track;
}

export async function putStoryType(
  db: Firestore,
  caller: StoryTypeCaller,
  id: string,
  body: z.output<typeof putStoryTypeBodySchema>
): Promise<{ id: string; created: boolean; summary: StoryTypeSummary }> {
  assertMayWrite(caller);
  assertStoryTypeId(id);
  const doc = parseAuthoredStoryType(id, body.storyType);
  const author = authorOf(caller);
  const ref = db.collection(STORY_TYPES_COLLECTION).doc(id);
  const created = await db.runTransaction(async (tx) => {
    const existing = await tx.get(ref);
    if (existing.exists && !body.replace) {
      throw new ConflictError('A story type with this id already exists; send replace: true to overwrite it', { code: 'STORY_TYPE_EXISTS' });
    }
    if (existing.exists && body.ifUpdatedAt && isoOf(existing.get('updatedAt')) !== new Date(body.ifUpdatedAt).toISOString()) {
      throw new ConflictError('This story type changed since you opened it; reload and apply your change again', { code: 'STORY_TYPE_CHANGED' });
    }
    if (doc.status === 'live') {
      const hash = storyTypeContentHash(doc as unknown as Record<string, unknown>);
      const current = existing.exists ? storyTypeStoredSchema.safeParse(existing.data()) : null;
      const unchanged = current?.success === true && storedStoryTypeHash(current.data) === hash;
      await assertTestedForLive(db, tx, id, { hash, version: unchanged ? isoOf(existing.get('updatedAt')) : null });
    }
    if (existing.exists) {
      tx.set(ref.collection('history').doc(), { ...existing.data(), replacedAt: FieldValue.serverTimestamp(), replacedBy: author });
    }
    const track = trackOf(existing.data());
    const music = { ...track, ...(doc.backgroundMusic ?? {}) };
    const { backgroundMusic: _m, ...authored } = doc;
    tx.set(ref, {
      ...authored,
      ...(Object.keys(music).length > 0 ? { backgroundMusic: music } : {}),
      createdAt: existing.exists ? (existing.get('createdAt') ?? FieldValue.serverTimestamp()) : FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      lastWrittenBy: author,
    });
    return !existing.exists;
  });
  return { id, created, summary: summary(id, (await readStoryType(db, id))) };
}

export async function patchStoryType(
  db: Firestore,
  caller: StoryTypeCaller,
  id: string,
  body: z.output<typeof patchStoryTypeBodySchema>
): Promise<{ id: string; summary: StoryTypeSummary }> {
  assertMayWrite(caller);
  const ref = db.collection(STORY_TYPES_COLLECTION).doc(assertStoryTypeId(id));
  await db.runTransaction(async (tx) => {
    const existing = await tx.get(ref);
    if (!existing.exists) throw new NotFoundError('Story type not found', { code: 'STORY_TYPE_NOT_FOUND' });
    const checked = storyTypeStoredSchema.safeParse({ ...existing.data(), ...body });
    if (!checked.success) throw invalid(checked.error.issues);
    if (checked.data.status === 'live') {
      const hash = storedStoryTypeHash(checked.data);
      const before = storyTypeStoredSchema.safeParse(existing.data());
      const unchanged = before.success && storedStoryTypeHash(before.data) === hash;
      await assertTestedForLive(db, tx, id, { hash, version: unchanged ? isoOf(existing.get('updatedAt')) : null });
    }
    tx.update(ref, { ...body, updatedAt: FieldValue.serverTimestamp(), lastWrittenBy: authorOf(caller) });
  });
  return { id, summary: summary(id, await readStoryType(db, id)) };
}

export type StoryTypeHistoryEntry = {
  versionId: string;
  /** When this version was replaced, and by whom. */
  replacedAt: string | null;
  replacedBy: string | null;
  /** The version's own `updatedAt` (its version when it was current). */
  version: string | null;
  name: string | null;
  status: string | null;
};

/** Earlier versions of a story type, newest first (the 50 most recent). */
export async function listStoryTypeHistory(db: Firestore, id: string): Promise<StoryTypeHistoryEntry[]> {
  const ref = db.collection(STORY_TYPES_COLLECTION).doc(assertStoryTypeId(id));
  if (!(await ref.get()).exists) throw new NotFoundError('Story type not found', { code: 'STORY_TYPE_NOT_FOUND' });
  const snapshot = await ref.collection('history').get();
  return snapshot.docs
    .map((doc) => {
      const data = doc.data();
      return {
        versionId: doc.id,
        replacedAt: isoOf(data.replacedAt),
        replacedBy: typeof data.replacedBy === 'string' ? data.replacedBy : null,
        version: isoOf(data.updatedAt),
        name: typeof data.name === 'string' ? data.name : null,
        status: typeof data.status === 'string' ? data.status : null,
      };
    })
    .sort((a, b) => (b.replacedAt ?? '').localeCompare(a.replacedAt ?? ''))
    .slice(0, 50);
}

/** One earlier version through the stored schema (fields since removed are dropped). */
export async function readStoryTypeVersion(db: Firestore, id: string, versionId: string): Promise<StoryTypeStored> {
  const ref = db.collection(STORY_TYPES_COLLECTION).doc(assertStoryTypeId(id)).collection('history').doc(versionId);
  const doc = await ref.get();
  if (!doc.exists) throw new NotFoundError('No such earlier version', { code: 'VERSION_NOT_FOUND' });
  return parseStoredStoryType(`${id} (version ${versionId})`, doc.data() ?? {});
}

/**
 * Server-owned: record the music track's progress (`generating`, then `ready`
 * with the track, or `error`). Used by the music route only; a writer changes
 * the prompt through `putStoryType`.
 */
export async function recordStoryTypeMusic(
  db: Firestore,
  id: string,
  update:
    | { status: 'generating' }
    | { status: 'ready'; audioUrl: string; storagePath: string; durationMs: number }
    | { status: 'error'; message: string }
): Promise<void> {
  const ref = db.collection(STORY_TYPES_COLLECTION).doc(assertStoryTypeId(id));
  const now = FieldValue.serverTimestamp();
  const fields: Record<string, unknown> =
    update.status === 'generating'
      ? {
          'backgroundMusic.generation.status': 'generating',
          'backgroundMusic.generation.lastRunAt': now,
          'backgroundMusic.generation.lastErrorMessage': null,
        }
      : update.status === 'ready'
        ? {
            'backgroundMusic.audioUrl': update.audioUrl,
            'backgroundMusic.storagePath': update.storagePath,
            'backgroundMusic.durationMs': update.durationMs,
            'backgroundMusic.generation.status': 'ready',
            'backgroundMusic.generation.lastCompletedAt': now,
            'backgroundMusic.generation.lastErrorMessage': null,
          }
        : { 'backgroundMusic.generation.status': 'error', 'backgroundMusic.generation.lastErrorMessage': update.message };
  await ref.update({ ...fields, updatedAt: now });
}
