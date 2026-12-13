/**
 * The Styles a child can choose from when making a Book (Sprint 4 of
 * docs/sprints/personal-styles/PLAN.md): the family's own `ready` Styles
 * first, then the curated ones, both filtered to the child's age here on the
 * server (this retires the clients' own `styleSuitsAge`). Each choice says its
 * `kind`, and carries only what a chooser shows: never reference images,
 * prompts or storage paths.
 */
import type { Firestore } from 'firebase-admin/firestore';
import { STYLES_COLLECTION, styleFromDocument } from './styles';
import { PERSONAL_STYLES_COLLECTION, personalStyleFromDocument, personalStyleRefusal } from './personal-styles';

export type BookStyleChoice = {
  id: string;
  kind: 'curated' | 'personal';
  title: string;
  /**
   * The sample picture. Curated: a public URL. Personal: the family-only route
   * `/api/book-styles/{id}/sample`, which a client fetches with its token.
   */
  sampleImageUrl: string | null;
  /** True when `sampleImageUrl` needs the caller's token (personal Styles). */
  samplePrivate: boolean;
  ageFrom: number | null;
  ageTo: number | null;
};

export type BookStyleList = {
  styles: BookStyleChoice[];
  /** How many of `styles` are the family's own: the chooser's "Made by your family" group. */
  familyCount: number;
};

function ageOf(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/** Whether a Style suits a child of this age (unknown age: every Style). */
export function suitsAge(choice: Pick<BookStyleChoice, 'ageFrom' | 'ageTo'>, age: number | null): boolean {
  if (age === null) return true;
  if (choice.ageFrom !== null && age < choice.ageFrom) return false;
  if (choice.ageTo !== null && choice.ageTo > 0 && age > choice.ageTo) return false;
  return true;
}

export function bookStyleSamplePath(styleId: string): string {
  return `/api/book-styles/${styleId}/sample`;
}

export async function listBookStyles(
  db: Firestore,
  options: { ownerUid: string; age: number | null; includePersonal: boolean }
): Promise<BookStyleList> {
  const [curatedSnap, personalSnap] = await Promise.all([
    db.collection(STYLES_COLLECTION).get(),
    options.includePersonal ? db.collection(PERSONAL_STYLES_COLLECTION).where('ownerUid', '==', options.ownerUid).get() : null,
  ]);

  const family: BookStyleChoice[] = [];
  for (const doc of personalSnap?.docs ?? []) {
    const raw = (doc.data() ?? {}) as Record<string, unknown>;
    const style = personalStyleFromDocument(doc.id, raw);
    // The same rule Book creation applies: only what `checkStyle` would accept is offered.
    if (!style || personalStyleRefusal(style, options.ownerUid) !== null) continue;
    const choice: BookStyleChoice = {
      id: doc.id,
      kind: 'personal',
      title: style.name,
      sampleImageUrl: typeof raw.sampleStoragePath === 'string' && raw.sampleStoragePath ? bookStyleSamplePath(doc.id) : null,
      samplePrivate: true,
      ageFrom: ageOf(raw.ageFrom),
      ageTo: ageOf(raw.ageTo),
    };
    if (suitsAge(choice, options.age)) family.push(choice);
  }
  family.sort((a, b) => a.title.localeCompare(b.title));

  const curatedEntries: Array<{ choice: BookStyleChoice; preferred: boolean }> = [];
  for (const doc of curatedSnap.docs) {
    const raw = (doc.data() ?? {}) as Record<string, unknown>;
    // A Style without a prompt cannot draw a Book, so it is not offered.
    const style = styleFromDocument(doc.id, raw);
    if (!style) continue;
    const choice: BookStyleChoice = {
      id: doc.id,
      kind: 'curated',
      title: style.name,
      sampleImageUrl: style.sampleImageUrl,
      samplePrivate: false,
      ageFrom: ageOf(raw.ageFrom),
      ageTo: ageOf(raw.ageTo),
    };
    if (suitsAge(choice, options.age)) curatedEntries.push({ choice, preferred: raw.preferred === true });
  }
  // Preferred first, then by title, as the catalogue has always been shown.
  const curated = curatedEntries
    .sort((a, b) => (a.preferred === b.preferred ? a.choice.title.localeCompare(b.choice.title) : a.preferred ? -1 : 1))
    .map((entry) => entry.choice);

  return { styles: [...family, ...curated], familyCount: family.length };
}
