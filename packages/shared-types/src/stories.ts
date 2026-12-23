// ============================================================================
// Story creation (slice 5.4): POST /api/stories, /turns, /hide, /unhide, /finish,
// DELETE /api/stories/{id}, GET /api/stories/hidden
// and the read routes GET /api/stories, GET /api/stories/{id},
// GET /api/creation-modes. Routes answer { ok: true, data } or
// { ok: false, error: { code, message } }.
// ============================================================================

export type CreationModeId = 'wizard' | 'freeplay' | 'guided' | 'friends' | 'adventure';
export type StoryStatus = 'creating' | 'finishing' | 'complete' | 'failed';
export type TurnExpects = 'choice' | 'text' | 'castPick';

/** A way to make a story, presented kid-safely (GET /api/creation-modes). */
export type CreationModeView = {
  modeId: CreationModeId;
  name: string;
  description: string;
  icon: string | null;
  gradient: string | null;
  darkGradient: string | null;
  loadingMessage: string | null;
  recommended: boolean;
  /** Advice for the child: what this mode is for (`about`) and how to get the best story from it (`howTo`). */
  guide: { about: string | null; howTo: string | null };
};

export type StoryCastView = {
  castId: string;
  kind: 'child' | 'character';
  role: 'hero' | 'supporting';
  displayName: string;
  avatarUrl: string | null;
  /** A character's description (how a play screen introduces a new one); null for children. */
  description: string | null;
};

/** A Story with every text rendered with names (server-side). */
export type StoryView = {
  id: string;
  childId: string;
  modeId: CreationModeId;
  storyTypeId: string | null;
  status: StoryStatus;
  title: string | null;
  synopsis: string | null;
  /** The finished text; null while the Story is being created. */
  text: string | null;
  /** The finished text a page at a time, one paragraph a page, for the reader; empty until finished. */
  pages: string[];
  cast: StoryCastView[];
  turnCount: number;
  error: { code: string; message: string } | null;
  createdAt: string | null;
  updatedAt: string | null;
  completedAt: string | null;
  /**
   * Characters this story made that the child has not answered "Keep as a friend?" for yet, at most
   * three, in the order they appeared; empty until the Story is `complete`.
   */
  newFriends: StoryNewFriend[];
};

/** A Story the child put away (GET /api/stories/hidden, grown-ups only). */
export type HiddenStoryView = StoryView & { hiddenAt: string | null };

export type StoryNewFriend = { id: string; displayName: string; avatarUrl: string | null };

/** Icons a story choice can show when it names no cast member; each client maps every key to a drawing. */
export type TurnIconKey =
  | 'animal' | 'bird' | 'boat' | 'book' | 'bug' | 'cake' | 'castle' | 'cat' | 'cave' | 'cloud' | 'crown' | 'dog' | 'door'
  | 'dragon' | 'fish' | 'flower' | 'food' | 'friends' | 'ghost' | 'gift' | 'hide' | 'home' | 'key' | 'light' | 'look' | 'magic'
  | 'map' | 'moon' | 'mountain' | 'music' | 'party' | 'plane' | 'rabbit' | 'rain' | 'robot' | 'rocket' | 'run' | 'snow' | 'star'
  | 'sun' | 'train' | 'car' | 'treasure' | 'tree' | 'water';

/** What a choice shows besides its words: the cast member it names (avatar once drawn), else an icon. Chosen on the server. */
export type TurnOptionPicture = { kind: 'cast'; castId: string; avatarUrl: string | null } | { kind: 'icon'; icon: TurnIconKey };

/** A prompt turn read aloud in the child's narrator voice (while "Read to me" is on). A clip that could not be made is null. */
export type TurnNarration = { voiceId: string; promptUrl: string | null; optionUrls: Record<string, string | null> };

export type TurnOptionView = {
  id: string;
  display: string;
  preselected?: boolean;
  /** Null when nothing fits; absent from servers before the pre-reader turn. */
  picture?: TurnOptionPicture | null;
};

/** One turn of a Story (GET /api/stories/{id}). */
export type StoryTurnView = {
  index: number;
  role: 'ai' | 'child';
  kind: 'prompt' | 'input' | 'done';
  promptDisplay: string | null;
  options: TurnOptionView[] | null;
  expects: TurnExpects | null;
  /** Show a "type your own" box: with the options ("something else…"), or alone when `expects` is `text`. */
  acceptsText: boolean;
  progress: { step: number; of: number | null } | null;
  inputDisplay: string | null;
  addedCast: string[];
  /** Characters this turn created (a subset of `addedCast`): introduce each one (name, avatar, description) before the prompt. */
  introducedCast: string[];
  /** The prompt and each option read aloud; null when the child's "Read to me" is off. Absent from older servers. */
  narration?: TurnNarration | null;
};

/** What the child sends. */
export type ChildInput =
  | { kind: 'choice'; optionId: string }
  | { kind: 'text'; text: string }
  | { kind: 'castPick'; castIds: string[] };

export type CreateStoryRequest = {
  childId: string;
  modeId: CreationModeId;
  castIds?: string[];
  /** adventure only: skip the story-type question. */
  storyTypeId?: string;
  /** One per tap; a repeat returns the same Story and first turn. */
  idempotencyKey: string;
};

export type SendTurnRequest = {
  input: ChildInput;
  /** One per answer; a repeat returns the recorded reply. */
  idempotencyKey: string;
};

/** POST /api/stories and POST /api/stories/{id}/turns. */
export type StoryTurnResult = {
  storyId: string;
  status: StoryStatus;
  turn: Omit<StoryTurnView, 'role' | 'inputDisplay'>;
  /** False when this repeated an earlier request (same idempotency key). */
  created: boolean;
};

/** `GET /api/stories/{id}/music`: the track to loop while the Story is `creating`, and the child's preference. */
export type StoryMusicView = {
  audioUrl: string | null;
  source: 'storyType' | 'mode' | 'default' | null;
  musicEnabled: boolean;
};
