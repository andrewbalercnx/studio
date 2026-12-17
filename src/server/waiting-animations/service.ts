/**
 * Waiting animations (purchasing phase 3d): what plays on the child's screen while the storyteller
 * writes the next question, to cover the wait.
 *
 * - The **library**: ready-made animations (`waitingAnimations`, edited at /admin/waiting-animations),
 *   one of them the default. Every family can choose from it. An admin uploads a file, or generates
 *   one from a description (`./generate.ts`, `./jobs.ts`); a generated one is offered only once ready.
 * - **Their own dance**: the child's avatar made into a dance video (`likeness.avatarAnimation`), a
 *   premium feature (`feature_dancing_avatar`, given by paid plans) while `purchasing` is on.
 *
 * The parent picks one per child (`children.waitingAnimationId`: a library id, `own`, or null for
 * the default). Which one plays is decided here, never in a client: the parent's pick if it is still
 * available, else their own dance when the family has it, else the library default.
 */
import { FieldValue, type DocumentData, type Firestore } from 'firebase-admin/firestore';
import type { WaitingAnimationAdminView, WaitingAnimationChoice, WaitingAnimations } from '@storypic/shared-types';
import { familyHasFeature, planFeatureError, type AIMeterDeps } from '../entitlements/ai-meter';
import { BadRequestError, ConflictError, NotFoundError } from '../errors';
import type { VerifiedUser } from '../http';
import type { BlobStore } from '../books/media';
import { requireOwnChild } from '../creation/views';

export const WAITING_ANIMATIONS = 'waitingAnimations';
/** The child's own dance, as a choice. */
export const OWN = 'own';
/** Kinds a library animation may be (the play view shows videos and images). */
export const WAITING_ANIMATION_TYPES = ['video/mp4', 'video/webm', 'image/gif', 'image/webp', 'image/png'] as const;
export const MAX_WAITING_ANIMATION_BYTES = 10 * 1024 * 1024;

export type WaitingAnimationDeps = Pick<AIMeterDeps, 'db' | 'now' | 'purchasingOn'> & { blobs: BlobStore };

type LibraryItem = { id: string; name: string; url: string; isDefault: boolean; active: boolean; order: number };

/** Absent on uploads (always ready); `generating` or `failed` while an admin's generated one is made. */
function statusOf(data: DocumentData): 'ready' | 'generating' | 'failed' {
  return data.status === 'generating' || data.status === 'failed' ? data.status : 'ready';
}

function toItem(id: string, data: DocumentData): LibraryItem | null {
  if (statusOf(data) !== 'ready' || typeof data.url !== 'string' || !data.url) return null;
  return {
    id,
    name: typeof data.name === 'string' && data.name ? data.name : 'Animation',
    url: data.url,
    isDefault: data.isDefault === true,
    active: data.active !== false,
    order: Number.isFinite(Number(data.order)) ? Number(data.order) : 0,
  };
}

async function library(db: Firestore): Promise<LibraryItem[]> {
  const snap = await db.collection(WAITING_ANIMATIONS).get();
  return snap.docs
    .map((d) => toItem(d.id, d.data()))
    .filter((i): i is LibraryItem => i !== null)
    .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
}

/** The pick that plays, from the choices on offer. Pure. */
export function resolveWaitingAnimation(choices: WaitingAnimationChoice[], selectedId: string | null): WaitingAnimationChoice | null {
  const picked = selectedId ? choices.find((c) => c.id === selectedId) : undefined;
  if (picked) return picked;
  return choices.find((c) => c.kind === 'own') ?? choices.find((c) => c.isDefault) ?? choices[0] ?? null;
}

/** The choices for one child and which plays. Parent of the child only. */
export async function waitingAnimationsFor(deps: WaitingAnimationDeps, user: VerifiedUser, childId: string): Promise<WaitingAnimations> {
  const { ownerUid, data } = await requireOwnChild(deps.db, user, childId);
  return choicesOf(deps, ownerUid, childId, data);
}

async function choicesOf(deps: WaitingAnimationDeps, ownerUid: string, childId: string, data: Record<string, unknown>): Promise<WaitingAnimations> {
  const [items, ownAllowed] = await Promise.all([library(deps.db), familyHasFeature(deps, ownerUid, 'feature_dancing_avatar')]);
  const likeness = (data.likeness ?? {}) as { avatarAnimation?: unknown };
  const ownUrl = typeof likeness.avatarAnimation === 'string' && likeness.avatarAnimation ? likeness.avatarAnimation : null;
  const choices: WaitingAnimationChoice[] = [];
  if (ownUrl && ownAllowed) choices.push({ id: OWN, kind: 'own', name: 'Their own dance', url: ownUrl, isDefault: false });
  for (const item of items.filter((i) => i.active)) choices.push({ id: item.id, kind: 'library', name: item.name, url: item.url, isDefault: item.isDefault });
  const selectedId = typeof data.waitingAnimationId === 'string' ? data.waitingAnimationId : null;
  const playing = resolveWaitingAnimation(choices, selectedId);
  return {
    childId,
    choices,
    selectedId,
    playing: playing ? { id: playing.id, url: playing.url } : null,
    ownLocked: !ownAllowed,
  };
}

/** Pick a child's waiting animation: a library id, `own`, or null for the default. */
export async function setWaitingAnimation(deps: WaitingAnimationDeps, user: VerifiedUser, childId: string, id: string | null): Promise<WaitingAnimations> {
  const { ownerUid, data } = await requireOwnChild(deps.db, user, childId);
  if (id !== null) {
    const current = await choicesOf(deps, ownerUid, childId, data);
    if (!current.choices.some((c) => c.id === id)) {
      if (id === OWN && current.ownLocked) throw planFeatureError('feature_dancing_avatar');
      throw new NotFoundError('That animation is not available', { code: 'ANIMATION_NOT_FOUND' });
    }
  }
  await deps.db.collection('children').doc(childId).update({ waitingAnimationId: id, updatedAt: FieldValue.serverTimestamp() });
  return choicesOf(deps, ownerUid, childId, { ...data, waitingAnimationId: id });
}

// ---------------------------------------------------------------------------
// Admin: the library
// ---------------------------------------------------------------------------

const str = (value: unknown): string | null => (typeof value === 'string' && value ? value : null);

function adminView(id: string, data: DocumentData): WaitingAnimationAdminView {
  const status = statusOf(data);
  return {
    id,
    name: str(data.name) ?? 'Animation',
    url: status === 'ready' ? str(data.url) : null,
    contentType: str(data.contentType),
    isDefault: data.isDefault === true,
    active: data.active !== false,
    order: Number.isFinite(Number(data.order)) ? Number(data.order) : 0,
    source: data.source === 'generated' ? 'generated' : 'upload',
    status,
    prompt: str(data.prompt),
    stillUrl: str(data.stillUrl),
    error: status === 'failed' ? (str(data.error) ?? 'It could not be made') : null,
  };
}

export async function listLibrary(db: Firestore): Promise<WaitingAnimationAdminView[]> {
  const snap = await db.collection(WAITING_ANIMATIONS).get();
  return snap.docs.map((d) => adminView(d.id, d.data())).sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
}

/** Where a newly ready animation goes: the default when there is no active default yet, and last in order. */
export async function readyPlacement(db: Firestore): Promise<{ isDefault: boolean; order: number }> {
  const existing = (await db.collection(WAITING_ANIMATIONS).get()).docs.map((d) => adminView(d.id, d.data()));
  return {
    isDefault: !existing.some((e) => e.isDefault && e.active && e.status === 'ready'),
    order: existing.reduce((n, e) => Math.max(n, e.order), 0) + 1,
  };
}

function decodeDataUrl(dataUrl: string): { contentType: string; bytes: Buffer } {
  const match = /^data:([a-z]+\/[a-z0-9.+-]+);base64,(.+)$/i.exec(dataUrl);
  if (!match) throw new BadRequestError('The file must be a base64 data URL', { code: 'INVALID_FILE' });
  const contentType = match[1].toLowerCase();
  if (!(WAITING_ANIMATION_TYPES as readonly string[]).includes(contentType)) {
    throw new BadRequestError(`Use an MP4, WebM, GIF, WebP or PNG file (got ${contentType})`, { code: 'INVALID_FILE_TYPE' });
  }
  const bytes = Buffer.from(match[2], 'base64');
  if (bytes.length > MAX_WAITING_ANIMATION_BYTES) throw new BadRequestError('The file is over 10 MB', { code: 'FILE_TOO_LARGE' });
  return { contentType, bytes };
}

const EXTENSION: Record<string, string> = { 'video/mp4': 'mp4', 'video/webm': 'webm', 'image/gif': 'gif', 'image/webp': 'webp', 'image/png': 'png' };

/** Add a ready-made animation from an uploaded file. The first one becomes the default. */
export async function addToLibrary(
  deps: Pick<WaitingAnimationDeps, 'db' | 'blobs'>,
  admin: VerifiedUser,
  input: { name: string; dataUrl: string }
): Promise<WaitingAnimationAdminView[]> {
  const { contentType, bytes } = decodeDataUrl(input.dataUrl);
  const ref = deps.db.collection(WAITING_ANIMATIONS).doc();
  const stored = await deps.blobs.save(`waitingAnimations/${ref.id}.${EXTENSION[contentType]}`, bytes, contentType, { waitingAnimationId: ref.id });
  const { isDefault, order } = await readyPlacement(deps.db);
  await ref.set({
    name: input.name.trim(),
    status: 'ready',
    url: stored.url,
    storagePath: stored.storagePath,
    contentType,
    source: 'upload',
    isDefault,
    active: true,
    order,
    createdBy: admin.email ?? admin.uid,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });
  return listLibrary(deps.db);
}

/** Rename, switch on or off, reorder, or make the default (one default at a time; the default stays on). */
export async function updateLibraryItem(
  db: Firestore,
  id: string,
  patch: { name?: string; active?: boolean; order?: number; isDefault?: true }
): Promise<WaitingAnimationAdminView[]> {
  const ref = db.collection(WAITING_ANIMATIONS).doc(id);
  const snap = await ref.get();
  if (!snap.exists) throw new NotFoundError('No such animation', { code: 'ANIMATION_NOT_FOUND' });
  if ((patch.isDefault || patch.active === true) && statusOf(snap.data()!) !== 'ready') {
    throw new ConflictError('This animation is not ready yet', { code: 'ANIMATION_NOT_READY' });
  }
  if (patch.active === false && snap.get('isDefault') === true) {
    throw new ConflictError('Make another animation the default before switching this one off', { code: 'DEFAULT_ANIMATION' });
  }
  const others = patch.isDefault ? (await db.collection(WAITING_ANIMATIONS).where('isDefault', '==', true).get()).docs.filter((d) => d.id !== id) : [];
  await db.runTransaction(async (tx) => {
    for (const other of others) tx.update(other.ref, { isDefault: false, updatedAt: FieldValue.serverTimestamp() });
    tx.update(ref, {
      ...(patch.name !== undefined ? { name: patch.name.trim() } : {}),
      ...(patch.active !== undefined ? { active: patch.active } : {}),
      ...(patch.order !== undefined ? { order: patch.order } : {}),
      ...(patch.isDefault ? { isDefault: true, active: true } : {}),
      updatedAt: FieldValue.serverTimestamp(),
    });
  });
  return listLibrary(db);
}

/** Delete a ready-made animation (not the default). Children who picked it get the default. */
export async function deleteLibraryItem(deps: Pick<WaitingAnimationDeps, 'db' | 'blobs'>, id: string): Promise<WaitingAnimationAdminView[]> {
  const ref = deps.db.collection(WAITING_ANIMATIONS).doc(id);
  const snap = await ref.get();
  if (!snap.exists) throw new NotFoundError('No such animation', { code: 'ANIMATION_NOT_FOUND' });
  if (snap.get('isDefault') === true) throw new ConflictError('Make another animation the default before deleting this one', { code: 'DEFAULT_ANIMATION' });
  await ref.delete();
  for (const path of [snap.get('storagePath'), snap.get('stillPath')]) {
    if (typeof path === 'string' && path && deps.blobs.delete) await deps.blobs.delete(path).catch(() => undefined);
  }
  return listLibrary(deps.db);
}
