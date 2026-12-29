'use client';

/**
 * The choice animation in the play view: when a child picks an option, the
 * options they did not pick leave one after another (a random exit animation
 * each, with its sound), then the prompt leaves, then the picked option plays
 * the selection animation. It runs while the turn is sent, so something moves
 * on screen during the wait. Animations come from `GET /api/answer-animations`
 * (edited at /admin/answer-animations); with none configured, or when the
 * device asks for reduced motion, `run` resolves at once.
 */
import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { useUser } from '@/firebase/auth/use-user';
import { authFetch } from '@/lib/auth-fetch';
import type { AnswerAnimationSet, AnswerAnimationView } from '@/lib/stories/answer-animations';

/** Pause after each option leaves, before the next one starts. */
const BETWEEN_OPTIONS_MS = 500;
/** Pause before the prompt leaves. */
const BEFORE_PROMPT_MS = 500;
/** Pause between the prompt leaving and the picked option's celebration. */
const BEFORE_SELECTION_MS = 1000;

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function playSound(url: string | null) {
  if (!url) return;
  try {
    new Audio(url).play().catch(() => undefined); // autoplay can be blocked; the animation still runs
  } catch {
    // no audio support
  }
}

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

function styleOf(animation: AnswerAnimationView | null | undefined): CSSProperties | undefined {
  if (!animation) return undefined;
  return { animation: `${animation.cssAnimationName} ${animation.durationMs}ms ${animation.easing} forwards` };
}

export function useChoiceAnimation(quick = false) {
  const [confirmed, setConfirmed] = useState<string | null>(null);
  const { user } = useUser();
  const [set, setSet] = useState<AnswerAnimationSet | null>(null);
  const [running, setRunning] = useState(false);
  const [optionAnimations, setOptionAnimations] = useState<Map<string, AnswerAnimationView>>(new Map());
  const [promptAnimation, setPromptAnimation] = useState<AnswerAnimationView | null>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (!user || quick) return;
    let cancelled = false;
    authFetch('/api/answer-animations')
      .then((response) => response.json())
      .then((body) => {
        if (!cancelled && body?.ok) setSet(body.data as AnswerAnimationSet);
      })
      .catch(() => undefined); // decoration only: without it the play view simply moves straight on
    return () => {
      cancelled = true;
    };
  }, [user, quick]);

  /** Play the whole sequence for a pick; resolves when it has finished. */
  const run = useCallback(
    async (optionIds: string[], pickedId: string) => {
      // Submit concurrently. One short acknowledgement regardless of option count.
      if (quick) {
        if (prefersReducedMotion()) return;
        setRunning(true);
        setConfirmed(pickedId);
        await wait(260);
        if (mounted.current) {
          setConfirmed(null);
          setRunning(false);
        }
        return;
      }
      const exits = set?.exit ?? [];
      const selection = set?.selection ?? null;
      if ((exits.length === 0 && !selection) || prefersReducedMotion()) return;
      const randomExit = () => (exits.length ? exits[Math.floor(Math.random() * exits.length)] : null);

      setRunning(true);
      const map = new Map<string, AnswerAnimationView>();
      try {
        for (const id of optionIds.filter((o) => o !== pickedId)) {
          const exit = randomExit();
          if (!exit || !mounted.current) continue;
          map.set(id, exit);
          setOptionAnimations(new Map(map));
          playSound(exit.soundUrl);
          await wait(exit.durationMs + BETWEEN_OPTIONS_MS);
        }

        await wait(BEFORE_PROMPT_MS);
        const promptExit = randomExit();
        if (promptExit && mounted.current) {
          setPromptAnimation(promptExit);
          playSound(promptExit.soundUrl);
          await wait(promptExit.durationMs);
        }

        await wait(BEFORE_SELECTION_MS);
        if (selection && mounted.current) {
          map.set(pickedId, selection);
          setOptionAnimations(new Map(map));
          playSound(selection.soundUrl);
          await wait(selection.durationMs);
        }
      } finally {
        if (mounted.current) {
          setRunning(false);
          setOptionAnimations(new Map());
          setPromptAnimation(null);
        }
      }
    },
    [set, quick]
  );

  const used = [...optionAnimations.values(), ...(promptAnimation ? [promptAnimation] : [])];
  /** The @keyframes the running animations need, once each. */
  const keyframes = [...new Map(used.map((a) => [a.id, a.cssKeyframes])).values()].join('\n');

  return {
    run,
    running,
    confirmed,
    keyframes,
    optionStyle: (optionId: string) => styleOf(optionAnimations.get(optionId)),
    promptStyle: styleOf(promptAnimation),
  };
}
