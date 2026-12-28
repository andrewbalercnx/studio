import { levels } from '@/lib/reading-level';
import { z } from 'zod';
import { likenessSchema } from './likeness';

/**
 * Child and Character as the server reads them (domain-model.md, slice 5.7).
 *
 * Every stored document is in the target shape (`ownerUid` + `likeness.*`); the
 * old field names were migrated and dropped in slice 6.3. Documents are read
 * through `src/server/characters/entities.ts`, which maps them onto these schemas.
 */
const profileFields = {
  ownerUid: z.string().min(1),
  displayName: z.string().min(1),
  namePronunciation: z.string().nullable().default(null),
  pronouns: z.string().nullable().default(null),
  description: z.string().nullable().default(null),
  likes: z.array(z.string()).default([]),
  dislikes: z.array(z.string()).default([]),
  dateOfBirth: z.string().nullable().default(null),
  likeness: likenessSchema,
  deleted: z.boolean().default(false),
};

export const childSchema = z.object({
  ...profileFields,
  readingLevel: z.enum(levels).nullable().optional(),
  preferredVoiceId: z.string().nullable().default(null),
  autoReadAloud: z.boolean().default(true),
  /** Spoken story choices: each question and choice is read aloud while making a story. Off until a parent turns it on. */
  spokenTurns: z.boolean().default(false),
  /** Background music while making a story (default on). */
  musicEnabled: z.boolean().default(true),
  /**
   * Set by the parent when the family has more children than its `child_slots` (D18): a paused
   * child keeps everything made but cannot start a new story. Only enforced while `purchasing` is on.
   */
  paused: z.boolean().default(false),
  /**
   * What plays while the storyteller writes the next question: a `waitingAnimations` id, `own` (the
   * child's own dance, a paid-plan feature), or null for the default. Set through
   * `PUT /api/children/{id}/waiting-animation`; which one plays is decided on the server.
   */
  waitingAnimationId: z.string().nullable().default(null),
});
export type Child = z.infer<typeof childSchema>;

export const characterSchema = z.object({
  ...profileFields,
  type: z.string().nullable().default(null),
  relationship: z.string().nullable().default(null),
  /** A character for one child only; null = the whole family. */
  childId: z.string().nullable().default(null),
  origin: z.enum(['parent', 'story']).default('parent'),
  originStoryId: z.string().nullable().default(null),
  /**
   * A story-made character's answer to "Keep {name} as a friend?" at the end of its story: `kept`
   * brings it back in that child's stories; `declined` and null (no answer) do not. Null for parent-made.
   */
  keep: z.enum(['kept', 'declined']).nullable().default(null),
  usageCount: z.number().int().nonnegative().default(0),
});
export type Character = z.infer<typeof characterSchema>;

export type PersonKind = 'child' | 'character';
export const COLLECTION_FOR: Record<PersonKind, 'children' | 'characters'> = { child: 'children', character: 'characters' };

/** Profile fields a parent may edit (zod allowlist for the PATCH routes). */
export const editableProfileSchema = z.object({
  displayName: z.string().trim().min(1).max(60),
  namePronunciation: z.string().trim().max(60).nullable(),
  pronouns: z.string().trim().max(30).nullable(),
  description: z.string().trim().max(600).nullable(),
  likes: z.array(z.string().trim().min(1).max(60)).max(20),
  dislikes: z.array(z.string().trim().min(1).max(60)).max(20),
  dateOfBirth: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
});

export const editableChildSchema = editableProfileSchema.extend({
  readingLevel: z.enum(levels).nullable(),
  preferredVoiceId: z.string().trim().min(1).max(80).nullable(),
  autoReadAloud: z.boolean(),
  spokenTurns: z.boolean(),
  musicEnabled: z.boolean(),
  paused: z.boolean(),
});

export const editableCharacterSchema = editableProfileSchema.extend({
  type: z.string().trim().min(1).max(30).nullable(),
  relationship: z.string().trim().max(60).nullable(),
  childId: z.string().trim().min(1).nullable(),
});
