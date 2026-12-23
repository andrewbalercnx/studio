/**
 * What clients read about Stories through the API (slice 5.4): a Story with
 * every text rendered as the child reads it (names, no cast tokens), its cast
 * with names and avatars, and its turns as the play screens need them.
 *
 *   GET /api/stories?childId=…   listStoriesForChild  (newest first, hidden left out)
 *   GET /api/stories/{storyId}   getStoryWithTurns
 *   GET /api/admin/stories?ownerUid=…  listStoriesForOwner (admin; whole family)
 *   GET /api/creation-modes      listChoosableModes
 *
 * The web app reads `stories/{id}` and its `turns` with read-only listeners
 * while a Story is being created (owner-read rules); mobile and the readers
 * use these routes. Names are resolved here, never on a client.
 */
import { readLikeness } from '../characters/entities';
import type { Firestore, Timestamp } from 'firebase-admin/firestore';
import { stories } from '../data/repositories';
import type { WithId } from '../data/repository';
import type { CreationModeId, Story, StoryStatus, StoryTurn, TurnNarration, TurnOptionPicture } from '../data/schemas/story';
import { BadRequestError, NotFoundError } from '../errors';
import { assertOwner, type VerifiedUser } from '../http';
import { isTargetStory } from '../books/story-source';
import { loadTurns } from './context';
import { ageInYears } from './context';
import { listCreationModes, offeredAtAge, recommendedAtAge, type CreationMode } from './modes';
import { HERO_ALIASES, normalizeModelText, renderCastTokens } from './tokens';

export type StoryCastView = {
  castId: string;
  kind: 'child' | 'character';
  role: 'hero' | 'supporting';
  displayName: string;
  avatarUrl: string | null;
  /** A character's description (how a play screen introduces a new one); null for children. */
  description: string | null;
};

export type StoryView = {
  id: string;
  childId: string;
  modeId: CreationModeId;
  storyTypeId: string | null;
  status: StoryStatus;
  /** Names resolved (what the child reads); null until `story.finish` has run. */
  title: string | null;
  synopsis: string | null;
  /** The finished text with names; null while the Story is being created. */
  text: string | null;
  /** The text a page at a time for the reader: one paragraph a page (`readerPages`). */
  pages: string[];
  cast: StoryCastView[];
  turnCount: number;
  error: { code: string; message: string } | null;
  createdAt: string | null;
  updatedAt: string | null;
  completedAt: string | null;
  /**
   * Characters this story made that the child has not answered "Keep as a friend?" for, at most
   * `MAX_NEW_FRIENDS`, in the order they joined; empty until the Story is `complete`.
   */
  newFriends: StoryNewFriendView[];
};

export type StoryNewFriendView = { id: string; displayName: string; avatarUrl: string | null };

/** The most characters a child is asked about at the end of one story. */
export const MAX_NEW_FRIENDS = 3;

export type StoryTurnReadView = {
  index: number;
  role: StoryTurn['role'];
  kind: StoryTurn['kind'];
  promptDisplay: string | null;
  options: Array<{ id: string; display: string; preselected: boolean; picture: TurnOptionPicture | null }> | null;
  expects: StoryTurn['expects'];
  /** Show a "type your own" box. */
  acceptsText: boolean;
  progress: StoryTurn['progress'];
  inputDisplay: string | null;
  addedCast: string[];
  /** Characters this turn created: introduce them before the prompt. */
  introducedCast: string[];
  /** The prompt and options read aloud (while the child's "Read to me" was on when the turn was made). */
  narration: TurnNarration | null;
};

export type CreationModeView = {
  modeId: CreationModeId;
  name: string;
  description: string;
  icon: string | null;
  gradient: string | null;
  darkGradient: string | null;
  loadingMessage: string | null;
  recommended: boolean;
  /** Advice for the child: what this mode is for and how to get the best story from it. */
  guide: { about: string | null; howTo: string | null };
};

// ---------------------------------------------------------------------------
// People (owner-scoped) and rendering
// ---------------------------------------------------------------------------

type Person = {
  id: string;
  kind: 'child' | 'character';
  displayName: string;
  avatarUrl: string | null;
  description: string | null;
  /** Characters only: the story that made it, and whether the child has answered "Keep as a friend?". */
  originStoryId: string | null;
  keepAnswered: boolean;
  deleted: boolean;
};

function str(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;
}

/** The owner's children and characters (deleted ones too: a finished story keeps its names). */
async function loadPeople(db: Firestore, ownerUid: string): Promise<Map<string, Person>> {
  const [children, characters] = await Promise.all([
    db.collection('children').where('ownerUid', '==', ownerUid).get(),
    db.collection('characters').where('ownerUid', '==', ownerUid).get(),
  ]);
  const people = new Map<string, Person>();
  for (const doc of children.docs) {
    const data = doc.data();
    people.set(doc.id, {
      id: doc.id,
      kind: 'child',
      displayName: str(data.displayName) ?? 'the child',
      avatarUrl: readLikeness(data).avatar,
      description: null,
      originStoryId: null,
      keepAnswered: false,
      deleted: isDeleted(data),
    });
  }
  for (const doc of characters.docs) {
    const data = doc.data();
    people.set(doc.id, {
      id: doc.id,
      kind: 'character',
      displayName: str(data.displayName) ?? 'a friend',
      avatarUrl: readLikeness(data).avatar,
      description: str(data.description),
      originStoryId: data.origin === 'story' ? str(data.originStoryId) : null,
      keepAnswered: data.keep === 'kept' || data.keep === 'declined',
      deleted: isDeleted(data),
    });
  }
  return people;
}

/**
 * Stored text → words. Text from the engines carries `[[cast:id]]`; a title
 * the model proposed may still use another token form, which is resolved
 * within the owner's family first (an unknown id reads as "a friend").
 */
/**
 * The reader's pages: one paragraph a page (paragraphs are split on blank lines). A paragraph
 * longer than `MAX_PAGE_CHARS` is split at sentence ends, so no page is a wall of words; a single
 * sentence longer than that stays whole. Pure.
 */
export const MAX_PAGE_CHARS = 420;
export function readerPages(text: string | null): string[] {
  if (!text) return [];
  const pages: string[] = [];
  for (const paragraph of text.split(/\n\s*\n/).map((p) => p.replace(/\s+/g, ' ').trim()).filter(Boolean)) {
    if (paragraph.length <= MAX_PAGE_CHARS) {
      pages.push(paragraph);
      continue;
    }
    let page = '';
    for (const sentence of paragraph.match(/[^.!?]+[.!?]+["'”’)]*\s*|[^.!?]+$/g) ?? [paragraph]) {
      if (page && (page + sentence).trim().length > MAX_PAGE_CHARS) {
        pages.push(page.trim());
        page = '';
      }
      page += sentence;
    }
    if (page.trim()) pages.push(page.trim());
  }
  return pages;
}

export function renderForReader(text: string | null | undefined, people: Map<string, Person>, heroId: string): string | null {
  if (text === null || text === undefined) return null;
  const resolve = (raw: string): string | null => {
    if (HERO_ALIASES.has(raw)) return heroId;
    if (people.has(raw)) return raw;
    const lower = raw.toLowerCase();
    for (const person of people.values()) if (person.displayName.toLowerCase() === lower) return person.id;
    return null;
  };
  const tokens = normalizeModelText(text, resolve);
  return renderCastTokens(tokens, (id) => people.get(id)?.displayName ?? null)
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

function isDeleted(data: Record<string, unknown>): boolean {
  return data.deletedAt !== undefined && data.deletedAt !== null;
}

/** Characters made by this story, still there and not yet answered for: the end-of-story question. */
function newFriendsOf(story: WithId<Story>, people: Map<string, Person>): StoryNewFriendView[] {
  if (story.status !== 'complete') return [];
  const friends: StoryNewFriendView[] = [];
  for (const member of story.cast) {
    const person = people.get(member.castId);
    if (!person || person.kind !== 'character' || person.originStoryId !== story.id || person.keepAnswered || person.deleted) continue;
    friends.push({ id: person.id, displayName: person.displayName, avatarUrl: person.avatarUrl });
    if (friends.length === MAX_NEW_FRIENDS) break;
  }
  return friends;
}

function iso(value: Timestamp | null | undefined): string | null {
  return value && typeof value.toDate === 'function' ? value.toDate().toISOString() : null;
}

export function toStoryView(story: WithId<Story>, people: Map<string, Person>): StoryView {
  const cast: StoryCastView[] = story.cast.map((member) => {
    const person = people.get(member.castId);
    return {
      castId: member.castId,
      kind: member.ref.kind,
      role: member.role,
      displayName: person?.displayName ?? (member.ref.kind === 'child' ? 'the child' : 'a friend'),
      avatarUrl: person?.avatarUrl ?? null,
      description: renderForReader(person?.description, people, story.childId),
    };
  });
  const text = renderForReader(story.text, people, story.childId);
  return {
    id: story.id,
    childId: story.childId,
    modeId: story.modeId,
    storyTypeId: story.storyTypeId,
    status: story.status,
    title: renderForReader(story.title, people, story.childId),
    synopsis: renderForReader(story.synopsis, people, story.childId),
    text,
    pages: readerPages(text),
    cast,
    turnCount: story.turnCount,
    error: story.error,
    createdAt: iso(story.createdAt),
    updatedAt: iso(story.updatedAt),
    completedAt: iso(story.completedAt),
    newFriends: newFriendsOf(story, people),
  };
}

/** Modes whose turns took typed text before turns carried `acceptsText`. */
const TEXT_BEFORE_ACCEPTS_TEXT = new Set(['freeplay', 'guided']);

export function toTurnView(turn: StoryTurn, modeId?: string): StoryTurnReadView {
  return {
    index: turn.index,
    role: turn.role,
    kind: turn.kind,
    promptDisplay: turn.promptDisplay,
    options: turn.options?.map((o) => ({ id: o.id, display: o.display, preselected: o.preselected ?? false, picture: o.picture ?? null })) ?? null,
    expects: turn.expects,
    acceptsText: turn.acceptsText ?? (turn.expects === 'text' || TEXT_BEFORE_ACCEPTS_TEXT.has(modeId ?? '')),
    progress: turn.progress,
    inputDisplay: turn.inputDisplay,
    addedCast: turn.addedCast,
    introducedCast: turn.introducedCast ?? [],
    narration: turn.narration ?? null,
  };
}

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

/** The child's Stories (the caller's child, persona scope applied), newest first. Hidden ones (put away by the child, hide.ts) are left out. */
export async function listStoriesForChild(db: Firestore, user: VerifiedUser, childId: string): Promise<StoryView[]> {
  const { ownerUid } = await requireOwnChild(db, user, childId);
  return listStoryViews(db, ownerUid, { childId });
}

/** The caller's child (persona scope applied); 400 without an id, 404 when missing or soft-deleted. */
export async function requireOwnChild(db: Firestore, user: VerifiedUser, childId: string): Promise<{ ownerUid: string; data: Record<string, unknown> }> {
  if (!childId || childId.includes('/')) throw new BadRequestError('childId is required', { code: 'INVALID_QUERY' });
  const childSnap = await db.collection('children').doc(childId).get();
  const child = childSnap.data();
  if (!childSnap.exists || !child || (child.deletedAt !== undefined && child.deletedAt !== null) || typeof child.ownerUid !== 'string') {
    throw new NotFoundError('Child not found', { code: 'CHILD_NOT_FOUND', details: { childId } });
  }
  const ownerUid = child.ownerUid as string;
  await assertOwner(user, { ownerUid, childId }, 'Child');
  return { ownerUid, data: child };
}

/**
 * The modes for one child: `listChoosableModes` at the child's age (from
 * `dateOfBirth`). Without a child, or with no date of birth, every mode is
 * offered and the configured recommendation stands.
 */
export async function listChoosableModesForChild(db: Firestore, user: VerifiedUser, childId: string | null, now = new Date()): Promise<CreationModeView[]> {
  if (!childId) return listChoosableModes(db);
  const { data } = await requireOwnChild(db, user, childId);
  return listChoosableModes(db, { age: ageInYears(data.dateOfBirth, now) });
}

/**
 * Every Story one family owns (admin tooling: no ownership check here, the
 * route is admin-only), newest first, hidden ones left out. Same views as
 * `listStoriesForChild`; the client groups them by `childId`.
 */
export async function listStoriesForOwner(db: Firestore, ownerUid: string): Promise<StoryView[]> {
  if (!ownerUid || ownerUid.includes('/')) throw new BadRequestError('ownerUid is required', { code: 'OWNER_REQUIRED' });
  return listStoryViews(db, ownerUid);
}

/**
 * A family's (or one child's) Stories, newest first. By default the hidden ones
 * are left out (every child's list); `hidden: true` lists only those, each with
 * when it was put away (the grown-up's list, hide.ts).
 */
export async function listStoryViews(db: Firestore, ownerUid: string, options: { childId?: string; hidden: true }): Promise<(StoryView & { hiddenAt: string | null })[]>;
export async function listStoryViews(db: Firestore, ownerUid: string, options?: { childId?: string; hidden?: false }): Promise<StoryView[]>;
export async function listStoryViews(db: Firestore, ownerUid: string, options: { childId?: string; hidden?: boolean } = {}): Promise<StoryView[]> {
  const hidden = options.hidden === true;
  let q = db.collection('stories').where('ownerUid', '==', ownerUid);
  if (options.childId) q = q.where('childId', '==', options.childId);
  const snapshot = await q.get();
  const repo = stories.using(db);
  const found = snapshot.docs
    .filter((doc) => isTargetStory(doc.data()))
    .map((doc) => repo.parse(doc))
    .filter((story) => Boolean(story.hiddenAt) === hidden)
    .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
  if (found.length === 0) return [];
  const people = await loadPeople(db, ownerUid);
  return found.map((story) => {
    const view = toStoryView(story, people);
    return hidden ? { ...view, hiddenAt: story.hiddenAt?.toDate?.().toISOString() ?? null } : view;
  });
}

/** One of the caller's Stories (persona scope applied) and its turns, in order. */
export async function getStoryWithTurns(
  db: Firestore,
  user: VerifiedUser,
  storyId: string
): Promise<{ story: StoryView; turns: StoryTurnReadView[] }> {
  if (!storyId || storyId.includes('/')) throw new BadRequestError('Missing story id');
  const snapshot = await db.collection('stories').doc(storyId).get();
  if (!snapshot.exists || !isTargetStory(snapshot.data())) {
    throw new NotFoundError('Story not found', { code: 'STORY_NOT_FOUND', details: { id: storyId } });
  }
  const story = stories.using(db).parse(snapshot);
  await assertOwner(user, story, 'Story');
  const [people, turns] = await Promise.all([loadPeople(db, story.ownerUid), loadTurns(db, storyId)]);
  return { story: toStoryView(story, people), turns: turns.map((t) => toTurnView(t, story.modeId)) };
}

/**
 * The modes a child may choose from: live and enabled for kids, in display
 * order, with exactly one recommended (the configured one when it is offered,
 * else the wizard, else the first). The chooser is a child surface on every
 * client, so the same list goes to all of them.
 */
export async function listChoosableModes(db: Firestore, options: { age?: number | null } = {}): Promise<CreationModeView[]> {
  const age = options.age ?? null;
  const offered = (await listCreationModes(db)).filter(
    (mode: CreationMode) => mode.status === 'live' && mode.enabledForKids && offeredAtAge(mode, age)
  );
  const recommendedId =
    offered.find((m) => recommendedAtAge(m, age))?.modeId ??
    offered.find((m) => m.presentation.recommended)?.modeId ??
    offered.find((m) => m.modeId === 'wizard')?.modeId ??
    offered[0]?.modeId ??
    null;
  // The recommended mode leads, then any mode listed second (adventure by default); the rest keep their display order.
  const rank = (m: CreationMode) => (m.modeId === recommendedId ? 0 : m.ages.listSecond ? 1 : 2);
  const modes = [...offered].sort((a, b) => rank(a) - rank(b));
  return modes.map((mode) => ({
    modeId: mode.modeId,
    name: mode.presentation.name,
    description: mode.presentation.description,
    icon: mode.presentation.icon,
    gradient: mode.presentation.gradient,
    darkGradient: mode.presentation.darkGradient,
    loadingMessage: mode.presentation.loadingMessage,
    recommended: mode.modeId === recommendedId,
    guide: mode.presentation.guide,
  }));
}
