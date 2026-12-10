/**
 * Age bands on creation modes (`storyGenerators`), shared by the server (which
 * filters and recommends, src/server/creation/modes.ts) and the admin editor
 * (which shows the defaults).
 */
/**
 * Which children a mode is offered to, and which it is recommended for, by age
 * in whole years (bounds inclusive; null = no bound). Read from
 * `storyGenerators.{ageFrom, ageTo, recommendFrom, recommendTo}`; a field the
 * document does not have takes the mode's default below.
 */
export type ModeAgeBands = {
  ageFrom: number | null;
  ageTo: number | null;
  recommendFrom: number | null;
  recommendTo: number | null;
  /**
   * Listed second, straight after the recommended mode, wherever it is offered
   * (`storyGenerators.listSecond`). Adventure by default: writers author new story
   * types for it over time, so it is the standing second choice at every age.
   */
  listSecond: boolean;
};

export const NO_AGE_BANDS: ModeAgeBands = { ageFrom: null, ageTo: null, recommendFrom: null, recommendTo: null, listSecond: false };

/**
 * Defaults from the Sprint 2 campaign (docs/testing/creation-eval/2026-12-10-sprint2.md,
 * one session per child and mode): guided scored best at 3, freeplay at 5 to 11.
 * Friends scored 2 for the child's experience at 3 and 5 (long options a
 * pre-reader cannot read), so it is offered from 6. Adventure is offered at every
 * age and listed second: its story types are authored content that writers grow
 * and aim at ages over time, the mode's lever for engagement.
 */
export const DEFAULT_AGE_BANDS: Record<string, ModeAgeBands> = {
  gemini4: { ...NO_AGE_BANDS, recommendTo: 4 },
  gemini3: { ...NO_AGE_BANDS, recommendFrom: 5 },
  wizard: NO_AGE_BANDS,
  friends: { ...NO_AGE_BANDS, ageFrom: 6 },
  beat: { ...NO_AGE_BANDS, listSecond: true },
};
