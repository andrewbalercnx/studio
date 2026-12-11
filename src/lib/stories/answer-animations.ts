/**
 * What `GET /api/answer-animations` returns: the animations the play view runs
 * when a child picks a choice (see `src/server/creation/answer-animations.ts`).
 */
export type AnswerAnimationView = {
  id: string;
  cssAnimationName: string;
  cssKeyframes: string;
  durationMs: number;
  easing: string;
  /** The ElevenLabs sound effect to play with it, when one has been generated. */
  soundUrl: string | null;
};

export type AnswerAnimationSet = {
  exit: AnswerAnimationView[];
  selection: AnswerAnimationView | null;
};
