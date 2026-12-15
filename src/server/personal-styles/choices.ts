/**
 * The family's side of choosing a Style for a Book (Sprint 4): unlike the rest
 * of ./service.ts this is open in child mode, because the child is the one who
 * chooses. Only `ready` Styles are offered or shown; drafts, held, suspended
 * and deleted ones stay with the parent.
 */
import type { Firestore } from 'firebase-admin/firestore';
import { checkStyle, PERSONAL_STYLES_COLLECTION } from '../catalog';
import { NotFoundError } from '../errors';
import type { VerifiedUser } from '../http/auth';
import type { PrivateFileStore } from './service';

/** The sample picture of one of the family's ready Styles. 404 for anything else. */
export async function readChoosableStyleSample(
  deps: { db: Firestore; files: PrivateFileStore; enabledFor: (user: VerifiedUser) => Promise<boolean> },
  user: VerifiedUser,
  styleId: string
): Promise<{ data: Buffer; contentType: string }> {
  const notFound = () => new NotFoundError('Style not found', { code: 'STYLE_NOT_FOUND' });
  if (!(await deps.enabledFor(user))) throw notFound();
  const usable = await checkStyle(deps.db, styleId, user.uid);
  if (!usable.ok || usable.style.kind !== 'personal') throw notFound();
  const raw = (await deps.db.collection(PERSONAL_STYLES_COLLECTION).doc(styleId).get()).data();
  const path = typeof raw?.sampleStoragePath === 'string' ? raw.sampleStoragePath : null;
  const file = path ? await deps.files.read(path) : null;
  if (!file) throw new NotFoundError('No sample picture', { code: 'SAMPLE_NOT_FOUND' });
  return file;
}
