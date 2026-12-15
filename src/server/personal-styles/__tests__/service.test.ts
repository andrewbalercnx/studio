import { beforeEach, describe, expect, it } from 'vitest';
import { CURRENT_ATTESTATION_VERSION, checkStyle, type PersonalImageRightsInput } from '../../catalog';
import { FakeFirestore } from '../../testing/fake-firestore';
import type { VerifiedUser } from '../../http/auth';
import {
  addPersonalStyleImage,
  createPersonalStyle,
  deletePersonalStyle,
  getPersonalStyle,
  listPersonalStyles,
  readPersonalStyleImage,
  removePersonalStyleImage,
  updatePersonalStyle,
  type PersonalStyleDeps,
} from '../service';
import { seedFreePlan } from '../../testing/free-plan';

const user = (uid: string): VerifiedUser => ({ uid, email: null, claims: { uid } as unknown as VerifiedUser['claims'] });
const p1 = user('p1');
const p2 = user('p2');

const PNG = `data:image/png;base64,${Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]).toString('base64')}`;
const JPEG_BYTES_LABELLED_PNG = `data:image/png;base64,${Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]).toString('base64')}`;
const rights = (extra: Record<string, unknown> = {}) =>
  ({ origin: 'made-it', attestationVersion: CURRENT_ATTESTATION_VERSION, attested: true, source: { sourceUrl: null, rightsHolder: null, notes: null }, ...extra }) as PersonalImageRightsInput;

let fake: FakeFirestore;
let deps: PersonalStyleDeps;
let files: Map<string, { data: Buffer; contentType: string }>;
let flagOn: boolean;
let persona: string | null;

beforeEach(async () => {
  fake = new FakeFirestore(() => Date.now());
  await seedFreePlan(fake.asFirestore());
  files = new Map();
  flagOn = true;
  persona = null;
  deps = {
    db: fake.asFirestore(),
    files: {
      async save(storagePath, data, contentType) {
        files.set(storagePath, { data, contentType });
        return { storagePath, url: `gs://bucket/${storagePath}` };
      },
      async read(storagePath) {
        return files.get(storagePath) ?? null;
      },
      async delete(storagePath) {
        files.delete(storagePath);
      },
    },
    runner: { enqueueInTransaction: async () => ({ jobs: [], dispatch: async () => undefined }) },
    now: () => new Date('2026-12-13T12:00:00Z'),
    enabledFor: async () => flagOn,
    activeChildPersona: async () => persona,
  };
});

describe('who can use it', () => {
  it('is invisible while the flag is off', async () => {
    flagOn = false;
    await expect(listPersonalStyles(deps, p1)).rejects.toMatchObject({ status: 404, code: 'FEATURE_OFF' });
    await expect(createPersonalStyle(deps, p1, { name: 'x' })).rejects.toMatchObject({ code: 'FEATURE_OFF' });
  });

  it('is refused in child mode', async () => {
    persona = 'c1';
    await expect(createPersonalStyle(deps, p1, { name: 'x' })).rejects.toMatchObject({ status: 403, code: 'PARENT_ONLY' });
  });

  it("answers not found for another family's Style, on every operation", async () => {
    const style = await createPersonalStyle(deps, p1, { name: 'Ours' });
    const withImage = await addPersonalStyleImage(deps, p1, style.styleId, { dataUrl: PNG, rights: rights() });
    const imageId = withImage.images[0].imageId;
    const notFound = { status: 404, code: 'STYLE_NOT_FOUND' };
    await expect(getPersonalStyle(deps, p2, style.styleId)).rejects.toMatchObject(notFound);
    await expect(updatePersonalStyle(deps, p2, style.styleId, { name: 'Mine now' })).rejects.toMatchObject(notFound);
    await expect(addPersonalStyleImage(deps, p2, style.styleId, { dataUrl: PNG, rights: rights() })).rejects.toMatchObject(notFound);
    await expect(readPersonalStyleImage(deps, p2, style.styleId, imageId)).rejects.toMatchObject(notFound);
    await expect(removePersonalStyleImage(deps, p2, style.styleId, imageId)).rejects.toMatchObject(notFound);
    await expect(deletePersonalStyle(deps, p2, style.styleId)).rejects.toMatchObject(notFound);
    expect((await listPersonalStyles(deps, p2)).styles).toEqual([]);
    await expect(getPersonalStyle(deps, p1, 'pd-retro-space-age')).rejects.toMatchObject(notFound);
  });
});

describe('making a Style', () => {
  it('starts a draft and holds the family to three', async () => {
    for (const name of ['One', 'Two', 'Three']) await createPersonalStyle(deps, p1, { name });
    const list = await listPersonalStyles(deps, p1);
    expect(list).toMatchObject({ used: 3, maxStyles: 3, canCreate: false, statement: { version: CURRENT_ATTESTATION_VERSION } });
    expect(list.styles[0]).toMatchObject({ status: 'draft', statusLabel: 'Draft', canAddImages: true, imageCount: 0, maxImages: 5 });
    await expect(createPersonalStyle(deps, p1, { name: 'Four' })).rejects.toMatchObject({ status: 409, code: 'STYLE_LIMIT' });
    // A deleted Style frees its place.
    await deletePersonalStyle(deps, p1, list.styles[0].styleId);
    expect((await listPersonalStyles(deps, p1)).canCreate).toBe(true);
    await createPersonalStyle(deps, p1, { name: 'Four' });
  });

  it('renames and sets ages, refusing ages the wrong way round', async () => {
    const style = await createPersonalStyle(deps, p1, { name: 'Ours' });
    expect(await updatePersonalStyle(deps, p1, style.styleId, { name: 'Crayons', ageFrom: 3, ageTo: 6 })).toMatchObject({ name: 'Crayons', ageFrom: 3, ageTo: 6 });
    await expect(updatePersonalStyle(deps, p1, style.styleId, { ageFrom: 9 })).rejects.toMatchObject({ code: 'INVALID_AGES' });
  });
});

describe('adding pictures', () => {
  it('stores each picture privately with the parent answer and the statement they ticked', async () => {
    const style = await createPersonalStyle(deps, p1, { name: 'Ours' });
    const view = await addPersonalStyleImage(deps, p1, style.styleId, {
      dataUrl: PNG,
      rights: rights({ origin: 'permission', source: { rightsHolder: 'Aunt Jo', sourceUrl: 'https://example.com/jo' } }),
    });
    expect(view.images[0]).toMatchObject({ origin: 'permission', originLabel: 'Someone gave me permission', rightsHolder: 'Aunt Jo' });
    expect(view.images[0].previewPath).toBe(`/api/personal-styles/${style.styleId}/images/${view.images[0].imageId}`);

    const stored = fake.store.get(`personalStyles/${style.styleId}`)!;
    const image = (stored.images as Array<Record<string, any>>)[0];
    expect(image.url).toMatch(/^gs:\/\/bucket\/users\/p1\/styles\/ps_[0-9a-f]+\/[0-9a-f-]+\.png$/);
    expect(image.source).toMatchObject({ licence: 'licensed', rightsHolder: 'Aunt Jo', recordedBy: 'p1' });
    expect(image.attestation).toMatchObject({ textVersion: CURRENT_ATTESTATION_VERSION, origin: 'permission', uid: 'p1' });

    const file = await readPersonalStyleImage(deps, p1, style.styleId, image.id);
    expect(file.contentType).toBe('image/png');
  });

  it('trusts the bytes, not the label, and refuses non-images and oversize files', async () => {
    const style = await createPersonalStyle(deps, p1, { name: 'Ours' });
    const view = await addPersonalStyleImage(deps, p1, style.styleId, { dataUrl: JPEG_BYTES_LABELLED_PNG, rights: rights() });
    expect([...files.keys()][0]).toMatch(/\.jpg$/);
    expect(view.imageCount).toBe(1);
    const gif = `data:image/gif;base64,${Buffer.from('GIF89a....').toString('base64')}`;
    await expect(addPersonalStyleImage(deps, p1, style.styleId, { dataUrl: gif, rights: rights() })).rejects.toMatchObject({ code: 'INVALID_IMAGE_TYPE' });
    const big = `data:image/png;base64,${Buffer.alloc(8 * 1024 * 1024 + 1, 0x89).toString('base64')}`;
    await expect(addPersonalStyleImage(deps, p1, style.styleId, { dataUrl: big, rights: rights() })).rejects.toMatchObject({ code: 'IMAGE_TOO_LARGE' });
  });

  it('stops at five, and only while a draft', async () => {
    const style = await createPersonalStyle(deps, p1, { name: 'Ours' });
    for (let i = 0; i < 5; i++) await addPersonalStyleImage(deps, p1, style.styleId, { dataUrl: PNG, rights: rights() });
    await expect(addPersonalStyleImage(deps, p1, style.styleId, { dataUrl: PNG, rights: rights() })).rejects.toMatchObject({ code: 'TOO_MANY_IMAGES' });
    expect(files.size).toBe(5);
    expect((await getPersonalStyle(deps, p1, style.styleId)).canAddImages).toBe(false);

    fake.store.get(`personalStyles/${style.styleId}`)!.status = 'checking';
    const first = (await getPersonalStyle(deps, p1, style.styleId)).images[0].imageId;
    await expect(removePersonalStyleImage(deps, p1, style.styleId, first)).rejects.toMatchObject({ code: 'STYLE_NOT_EDITABLE' });
  });

  it('removes a picture and its file', async () => {
    const style = await createPersonalStyle(deps, p1, { name: 'Ours' });
    const view = await addPersonalStyleImage(deps, p1, style.styleId, { dataUrl: PNG, rights: rights() });
    const after = await removePersonalStyleImage(deps, p1, style.styleId, view.images[0].imageId);
    expect(after.imageCount).toBe(0);
    expect(files.size).toBe(0);
  });
});

describe('deleting a Style', () => {
  it('deletes the files, keeps the rights record without them, and stops it being used', async () => {
    const style = await createPersonalStyle(deps, p1, { name: 'Ours' });
    await addPersonalStyleImage(deps, p1, style.styleId, { dataUrl: PNG, rights: rights() });
    await addPersonalStyleImage(deps, p1, style.styleId, { dataUrl: PNG, rights: rights({ origin: 'out-of-copyright' }) });
    // As if Sprint 3 had made it ready.
    Object.assign(fake.store.get(`personalStyles/${style.styleId}`)!, { status: 'ready', stylePrompt: 'crayon' });
    expect((await checkStyle(deps.db, style.styleId, 'p1')).ok).toBe(true);

    expect(await deletePersonalStyle(deps, p1, style.styleId)).toEqual({ styleId: style.styleId, status: 'deleted', filesDeleted: 2 });
    expect(files.size).toBe(0);
    const stored = fake.store.get(`personalStyles/${style.styleId}`)!;
    expect(stored.status).toBe('deleted');
    expect((stored.images as Array<Record<string, unknown>>).map((i) => [i.url, (i.attestation as { origin: string }).origin])).toEqual([
      [null, 'made-it'],
      [null, 'out-of-copyright'],
    ]);
    expect(await checkStyle(deps.db, style.styleId, 'p1')).toEqual({ ok: false, code: 'STYLE_DELETED' });
    expect((await listPersonalStyles(deps, p1)).styles).toEqual([]);
    await expect(getPersonalStyle(deps, p1, style.styleId)).rejects.toMatchObject({ code: 'STYLE_NOT_FOUND' });
  });
});
