import type { DocumentData, Firestore } from 'firebase-admin/firestore';
import type { AnswerAnimationSet, AnswerAnimationView } from '@/lib/stories/answer-animations';

/**
 * The animations the play view runs when a child picks a choice (the
 * `answerAnimations` collection, edited at /admin/answer-animations): every
 * option the child did not pick leaves with a random `exit` animation, then the
 * prompt leaves, then the picked option plays the `selection` animation. It
 * covers the wait for the next turn with something moving on screen.
 *
 * Filtering (active only), ordering and the exit/selection split happen here,
 * so the clients only play what they are given.
 */
export type { AnswerAnimationSet, AnswerAnimationView };

const CACHE_TTL_MS = 60_000;
let cache: { value: AnswerAnimationSet; expiresAt: number } | null = null;

function toView(id: string, data: DocumentData): AnswerAnimationView | null {
  if (typeof data.cssAnimationName !== 'string' || typeof data.cssKeyframes !== 'string') return null;
  const durationMs = Number(data.durationMs);
  return {
    id,
    cssAnimationName: data.cssAnimationName,
    cssKeyframes: data.cssKeyframes,
    durationMs: Number.isFinite(durationMs) && durationMs > 0 ? Math.min(durationMs, 5_000) : 500,
    easing: typeof data.easing === 'string' && data.easing ? data.easing : 'ease-out',
    soundUrl: typeof data.soundEffect?.audioUrl === 'string' && data.soundEffect.audioUrl ? data.soundEffect.audioUrl : null,
  };
}

/** Active answer animations, exits in admin order, plus the first active selection animation. */
export async function listAnswerAnimations(db: Firestore): Promise<AnswerAnimationSet> {
  const snapshot = await db.collection('answerAnimations').where('isActive', '==', true).get();
  const docs = snapshot.docs
    .map((doc) => ({ order: Number(doc.get('order')) || 0, type: doc.get('type'), view: toView(doc.id, doc.data() ?? {}) }))
    .filter((d): d is { order: number; type: unknown; view: AnswerAnimationView } => d.view !== null)
    .sort((a, b) => a.order - b.order || a.view.id.localeCompare(b.view.id));
  return {
    exit: docs.filter((d) => d.type === 'exit').map((d) => d.view),
    selection: docs.find((d) => d.type === 'selection')?.view ?? null,
  };
}

/** `listAnswerAnimations` with a short per-process cache: every turn of every story asks for it. */
export async function cachedAnswerAnimations(db: Firestore, now: number = Date.now()): Promise<AnswerAnimationSet> {
  if (cache && cache.expiresAt > now) return cache.value;
  const value = await listAnswerAnimations(db);
  cache = { value, expiresAt: now + CACHE_TTL_MS };
  return value;
}
