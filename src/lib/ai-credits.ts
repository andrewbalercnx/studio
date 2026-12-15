/**
 * AI credits (docs/sprints/purchasing/PLAN.md, phase 1c-3; decisions D13–D15): one consumable meter,
 * `ai_credit`, for every costly AI action that is not a Story or a Book, priced per action in an
 * admin table (`config/aiCredits`), plus a per-family safety cap on AI actions per hour and per day.
 * Shared by the server meter (src/server/entitlements/ai-meter.ts) and the admin page.
 */
import { z } from 'zod';

/** The actions a family pays AI credits for. */
export const CREDIT_ACTIONS = ['photo_change', 'likeness_refresh', 'avatar_redraw', 'dance', 'character_create', 'read_aloud', 'voice_clone'] as const;
export type CreditAction = (typeof CREDIT_ACTIONS)[number];

/** Actions that cost no credits but count towards the safety cap. */
export const CAPPED_ACTIONS = ['story_start', 'story_turn', 'book_create', 'page_retry'] as const;
export type CappedAction = (typeof CAPPED_ACTIONS)[number];

export type MeteredAction = CreditAction | CappedAction;

export const CREDIT_ACTION_LABELS: Record<CreditAction, { label: string; per: string }> = {
  photo_change: { label: 'Add or remove a photo (the likeness is redone)', per: 'per photo' },
  likeness_refresh: { label: 'Refresh a likeness', per: 'per refresh' },
  avatar_redraw: { label: 'Draw a new avatar', per: 'per avatar' },
  dance: { label: 'Make the dance again', per: 'per dance' },
  character_create: { label: 'Add a character (its avatar is drawn)', per: 'per character' },
  read_aloud: { label: 'Read aloud (pronunciation test, voice preview)', per: 'per 1,000 characters' },
  voice_clone: { label: 'Clone a family voice', per: 'per voice' },
};

const credits = z.number().int().min(0).max(1000);

export const aiCreditsSchema = z.object({
  /** Credits each action costs; 0 makes it free (it still counts towards the safety cap). */
  prices: z.object(Object.fromEntries(CREDIT_ACTIONS.map((a) => [a, credits])) as Record<CreditAction, typeof credits>),
  /** Most AI actions one family may start per hour and per UTC day, whatever its plan. */
  safetyCap: z.object({ perHour: z.number().int().min(1), perDay: z.number().int().min(1) }),
  updatedBy: z.string().nullable().optional(),
});
export type AICredits = z.infer<typeof aiCreditsSchema>;

/**
 * Starting prices, set from the cost estimates in config/aiPricing (2026-12-14) at about 2p a credit:
 * a likeness refresh is a description and a portrait (~5p), a new avatar one picture (~5p), the dance a
 * video clip (~50p), a character its avatar, 1,000 read characters ~6p. Photo changes redo the likeness
 * but are part of setting a child up, so they cost less than a refresh.
 */
export const DEFAULT_AI_CREDITS: AICredits = {
  prices: { photo_change: 1, likeness_refresh: 3, avatar_redraw: 2, dance: 10, character_create: 2, read_aloud: 1, voice_clone: 5 },
  safetyCap: { perHour: 60, perDay: 300 },
};
