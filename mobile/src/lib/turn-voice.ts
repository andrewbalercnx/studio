import { useCallback, useEffect, useRef, useState } from 'react';
import { Audio } from 'expo-av';
import * as Speech from 'expo-speech';

/**
 * Reads a story turn aloud: the clip the server made in the child's narrator voice
 * (`turn.narration`), else the phone's own voice (expo-speech) when a clip could not be made.
 * One thing speaks at a time; `speaking` names it (`'prompt'` or an option id) while it does.
 * The web app's `useTurnVoice` does the same.
 */
export function useTurnVoice() {
  const [speaking, setSpeaking] = useState<string | null>(null);
  const sound = useRef<Audio.Sound | null>(null);
  const run = useRef(0);

  const stop = useCallback(() => {
    run.current += 1;
    const current = sound.current;
    sound.current = null;
    current?.unloadAsync().catch(() => undefined);
    Speech.stop();
    setSpeaking(null);
  }, []);

  const say = useCallback(
    async (key: string, text: string, url: string | null) => {
      stop();
      const mine = run.current;
      setSpeaking(key);
      const done = () => {
        if (run.current === mine) setSpeaking(null);
      };
      if (url) {
        try {
          await Audio.setAudioModeAsync({ playsInSilentModeIOS: true });
          const { sound: clip } = await Audio.Sound.createAsync({ uri: url }, { shouldPlay: true });
          if (run.current !== mine) {
            await clip.unloadAsync();
            return;
          }
          sound.current = clip;
          clip.setOnPlaybackStatusUpdate((status) => {
            if (!status.isLoaded || status.didJustFinish) done();
          });
          return;
        } catch {
          // Fall through to the phone's voice.
        }
      }
      if (!text) return done();
      Speech.speak(text, { onDone: done, onStopped: done, onError: done });
    },
    [stop]
  );

  useEffect(() => stop, [stop]);

  return { say, stop, speaking };
}
