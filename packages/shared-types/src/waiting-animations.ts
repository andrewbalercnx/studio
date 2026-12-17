/**
 * Waiting animations: what plays on the child's screen while the storyteller writes the next
 * question (`GET /api/children/{id}/waiting-animations`).
 */

/** One animation a parent can pick for a child. */
export type WaitingAnimationChoice = {
  /** A library animation's id, or `own` for the child's own dance. */
  id: string;
  kind: 'own' | 'library';
  name: string;
  /** A video (mp4, webm) or an animated image. */
  url: string;
  /** The library's default (plays when nothing else is picked and there is no own dance). */
  isDefault: boolean;
};

export type WaitingAnimations = {
  childId: string;
  choices: WaitingAnimationChoice[];
  /** The parent's pick; null means "the default". */
  selectedId: string | null;
  /** What plays now, decided on the server; null when there is nothing to play (the still avatar is shown). */
  playing: { id: string; url: string } | null;
  /** The child's own dance needs a paid plan the family does not have. */
  ownLocked: boolean;
};

/** A ready-made animation in the library (admin). */
export type WaitingAnimationAdminView = {
  id: string;
  name: string;
  /** The file; null until a generated one is ready. */
  url: string | null;
  contentType: string | null;
  isDefault: boolean;
  active: boolean;
  order: number;
  source: 'upload' | 'generated';
  /** Uploads are always ready; a generated one is `generating` until its video is stored, or `failed`. */
  status: 'ready' | 'generating' | 'failed';
  /** What the admin described (generated only). */
  prompt: string | null;
  /** The drawn character the video starts from (generated only). */
  stillUrl: string | null;
  /** Why it could not be made (failed only). */
  error: string | null;
};
