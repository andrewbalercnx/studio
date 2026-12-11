'use client';

import { useEffect, useRef, useState } from 'react';

type Options = {
  /** The track to loop; null = nothing to play. */
  audioUrl: string | null;
  /** Play while true; fade out and pause when it turns false. */
  playing: boolean;
  /** Volume while playing (0–1). */
  volume?: number;
  /** Fade in/out time in ms. */
  fadeMs?: number;
};

const STEP_MS = 50;

/**
 * Loops one background track while `playing` is true, fading in and out on the
 * audio element's own volume (Firebase Storage URLs have no CORS headers, so
 * Web Audio cannot be used on them). Browsers refuse to start audio before the
 * page has had a tap or key press: a refused start is retried on the next one.
 */
export function useBackgroundMusic({ audioUrl, playing, volume = 0.35, fadeMs = 600 }: Options): { isPlaying: boolean } {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const fadeRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);

  useEffect(() => {
    if (!audioUrl) return;
    const audio = new Audio();
    audio.src = audioUrl;
    audio.loop = true;
    audio.preload = 'auto';
    audio.volume = 0;
    audioRef.current = audio;
    return () => {
      if (fadeRef.current) clearInterval(fadeRef.current);
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
      audioRef.current = null;
      setIsPlaying(false);
    };
  }, [audioUrl]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const fadeTo = (target: number, then?: () => void) => {
      if (fadeRef.current) clearInterval(fadeRef.current);
      const steps = Math.max(1, Math.round(fadeMs / STEP_MS));
      const delta = (target - audio.volume) / steps;
      let n = 0;
      fadeRef.current = setInterval(() => {
        n += 1;
        audio.volume = n >= steps ? target : Math.min(1, Math.max(0, audio.volume + delta));
        if (n >= steps) {
          if (fadeRef.current) clearInterval(fadeRef.current);
          fadeRef.current = null;
          then?.();
        }
      }, STEP_MS);
    };

    if (!playing) {
      if (!audio.paused) fadeTo(0, () => audio.pause());
      setIsPlaying(false);
      return;
    }

    let cancelled = false;
    const start = () => {
      audio
        .play()
        .then(() => {
          if (cancelled) return;
          setIsPlaying(true);
          fadeTo(volume);
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          // Autoplay refused: wait for the child's next tap or key press.
          if (err instanceof DOMException && err.name === 'NotAllowedError') {
            window.addEventListener('pointerdown', retry, { once: true });
            window.addEventListener('keydown', retry, { once: true });
          } else {
            console.warn('[useBackgroundMusic] Could not play', err);
          }
        });
    };
    const retry = () => {
      window.removeEventListener('pointerdown', retry);
      window.removeEventListener('keydown', retry);
      if (!cancelled) start();
    };
    start();
    return () => {
      cancelled = true;
      window.removeEventListener('pointerdown', retry);
      window.removeEventListener('keydown', retry);
    };
  }, [audioUrl, playing, volume, fadeMs]);

  return { isPlaying };
}
