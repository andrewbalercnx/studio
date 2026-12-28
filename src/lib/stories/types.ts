/**
 * Client-side views of Stories (slice 5.4).
 *
 * While a Story is being created the browser reads `stories/{id}` and its
 * `turns` directly (owner read-only rules) and changes them only through the
 * creation routes (`api.stories`, `src/lib/api.ts`). Lists and readers use the API's
 * rendered views (`GET /api/stories`, `GET /api/stories/{id}`), where names
 * are resolved on the server. The server schemas live in
 * `src/server/data/schemas/story.ts` (firebase-admin, not bundled for the
 * browser); these types mirror what the UI reads.
 */
import type { Timestamp } from 'firebase/firestore';
import type { CreationModeId, StoryStatus, TurnExpects, TurnNarration, TurnOptionPicture } from '@storypic/shared-types';

/** The API's views (`GET /api/stories…`, the creation routes) are defined once, in `@storypic/shared-types`. */
export type {
  CreationModeId,
  CreationModeView,
  StoryCastView,
  StoryStatus,
  StoryTurnResult,
  StoryTurnView,
  StoryView,
  TurnExpects,
  TurnIconKey,
  TurnNarration,
  TurnOptionPicture,
} from '@storypic/shared-types';
export { storyStatusLabel } from '@storypic/api-client';

/** `stories/{storyId}` as the play screen reads it. */
export type StoryDoc = {
  cast?: Array<{
    castId: string;
    ref: { kind: 'child' | 'character'; id: string };
    role: 'hero' | 'supporting';
    addedBy: 'setup' | 'child' | 'ai';
  }>;
  id: string;
  ownerUid: string;
  childId: string;
  modeId: CreationModeId;
  status: StoryStatus;
  turnCount: number;
  error: { code: string; message: string } | null;
  /** Set when the child put the story away (their ✕). */
  hiddenAt?: Timestamp | null;
  createdAt?: Timestamp;
};

export type TurnOption = { id: string; display: string; preselected?: boolean; picture?: TurnOptionPicture | null };

/** `stories/{storyId}/turns/{index}`. */
export type TurnDoc = {
  id: string;
  ownerUid: string;
  index: number;
  role: 'ai' | 'child';
  kind: 'prompt' | 'input' | 'done';
  promptDisplay: string | null;
  options: TurnOption[] | null;
  expects: TurnExpects | null;
  /** The mode takes the child's own typed answer here too. Null on turns stored before the field existed. */
  acceptsText?: boolean | null;
  progress: { step: number; of: number | null } | null;
  inputDisplay: string | null;
  /** All cast members joining this turn, including returning friends. */
  addedCast?: string[];
  /** Newly created characters to introduce before displaying this prompt. */
  introducedCast?: string[];
  /** The prompt and options read aloud (while "Read to me" is on). Absent on turns stored before the field existed. */
  narration?: TurnNarration | null;
};

/** Modes whose turns took typed text before turns carried `acceptsText` (same rule as the server's `toTurnView`). */
const TEXT_BEFORE_ACCEPTS_TEXT = new Set(['freeplay', 'guided']);

/** Whether to show the "type your own" box under this prompt's options. */
export function acceptsText(turn: TurnDoc, modeId: string): boolean {
  return turn.acceptsText ?? (turn.expects === 'text' || TEXT_BEFORE_ACCEPTS_TEXT.has(modeId));
}

/** The prompt the child should answer now: the latest AI prompt turn, if the Story is waiting for input. */
export function currentPrompt(turns: TurnDoc[]): TurnDoc | null {
  const latest = turns.reduce<TurnDoc | null>((acc, t) => (acc === null || t.index > acc.index ? t : acc), null);
  return latest && latest.role === 'ai' && latest.kind === 'prompt' ? latest : null;
}
