'use client';

/**
 * Plays the storyteller's voice on a story turn (issue #181): the clips the server made with the turn
 * (`turn.narration`), or, for a clip it could not make, the device's own voice. One thing speaks at a
 * time; saying something new stops what was speaking.
 *
 * `speaking` names what is being read and the word reached, so the screen can light that word. Server
 * clips carry no word timings, so the word follows the clip's progress through the text by length;
 * the device voice reports its own word boundaries.
 *
 * `blocked` is true when the browser refused to play without a tap (autoplay rules); the screen then
 * points at its "Hear it" button, and the next tap plays.
 */
import { useCallback, useEffect, useRef, useState } from 'react';

export type Speaking = { key: string; word: number };

/** Where each word starts in `text` (words are runs of non-space). */
export function wordStarts(text: string): number[] {
  const starts: number[] = [];
  const re = /\S+/g;
  for (let m = re.exec(text); m; m = re.exec(text)) starts.push(m.index);
  return starts;
}

/** The word a reader at `fraction` (0..1) of `text` is on. */
export function wordAt(text: string, fraction: number): number {
  const starts = wordStarts(text);
  if (starts.length === 0) return -1;
  const at = Math.max(0, Math.min(1, fraction)) * text.length;
  let word = 0;
  while (word + 1 < starts.length && starts[word + 1] <= at) word += 1;
  return word;
}

/** The word that starts at or before `charIndex`. */
function wordAtChar(text: string, charIndex: number): number {
  const starts = wordStarts(text);
  let word = -1;
  while (word + 1 < starts.length && starts[word + 1] <= charIndex) word += 1;
  return Math.max(0, word);
}

export function useTurnVoice() {
  const [speaking, setSpeaking] = useState<Speaking | null>(null);
  const [blocked, setBlocked] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const tokenRef = useRef(0);

  const stop = useCallback(() => {
    tokenRef.current += 1;
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audio.ontimeupdate = null;
      audio.onended = null;
      audio.onerror = null;
      audioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel();
    setSpeaking(null);
  }, []);

  useEffect(() => stop, [stop]);

  /** Read `text` aloud as `key`: the server's clip when there is one, else the device's voice. */
  const say = useCallback(
    (key: string, text: string, url: string | null) => {
      stop();
      const token = tokenRef.current;
      const current = () => token === tokenRef.current;
      const done = () => {
        if (current()) setSpeaking(null);
      };

      const deviceVoice = () => {
        if (typeof window === 'undefined' || !('speechSynthesis' in window) || !text) return done();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = 'en-GB';
        utterance.rate = 0.9;
        utterance.onboundary = (event) => {
          if (current() && event.name === 'word') setSpeaking({ key, word: wordAtChar(text, event.charIndex) });
        };
        utterance.onend = done;
        utterance.onerror = done;
        setSpeaking({ key, word: 0 });
        window.speechSynthesis.speak(utterance);
      };

      if (!url) return deviceVoice();
      const audio = new Audio(url);
      audioRef.current = audio;
      audio.ontimeupdate = () => {
        if (current() && audio.duration > 0)
          setSpeaking({
            key,
            word: wordAt(text, audio.currentTime / audio.duration),
          });
      };
      audio.onended = done;
      // A clip that cannot be fetched or decoded: the device reads the words instead.
      audio.onerror = () => {
        if (current()) deviceVoice();
      };
      setSpeaking({ key, word: 0 });
      audio.play().then(
        () => setBlocked(false),
        (error: unknown) => {
          if (!current()) return;
          if ((error as { name?: string })?.name === 'NotAllowedError') {
            setBlocked(true);
            setSpeaking(null);
          } else {
            deviceVoice();
          }
        },
      );
    },
    [stop],
  );

  return { say, stop, speaking, blocked };
}
