import { useEffect, useState, type ReactNode } from 'react';
import { Image, StyleSheet } from 'react-native';
import { ResizeMode, Video } from 'expo-av';
import { useApiClient } from '../contexts/ApiClientContext';
import { colors } from '../theme';

/** Files the library can hold that are videos; anything else (GIF, WebP, PNG) is shown as an image. */
const VIDEO = /\.(mp4|webm|mov)(\?|$)/i;

/**
 * What plays while the storyteller writes the next question: the child's waiting animation, as the
 * server decides it (`GET /api/children/{id}/waiting-animations` → `playing`: the parent's pick, their
 * own dance on a paid plan, or the library default). Shows `fallback` (the still avatar) until it is
 * known, when there is none, or when it cannot be fetched.
 */
export function WaitingAnimation({ childId, size, fallback }: { childId: string | null; size: number; fallback: ReactNode }) {
  const apiClient = useApiClient();
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    setUrl(null);
    if (!childId) return;
    apiClient.people
      .waitingAnimations(childId)
      .then((result) => live && setUrl(result.playing?.url ?? null))
      .catch((e) => console.warn('Waiting animation not loaded', e));
    return () => {
      live = false;
    };
  }, [apiClient, childId]);

  if (!url) return <>{fallback}</>;
  const style = [styles.round, { width: size, height: size, borderRadius: size / 2 }];
  return VIDEO.test(url) ? (
    <Video source={{ uri: url }} style={style} resizeMode={ResizeMode.COVER} shouldPlay isLooping isMuted testID="waiting-animation" />
  ) : (
    <Image source={{ uri: url }} style={style} testID="waiting-animation" />
  );
}

const styles = StyleSheet.create({
  round: { overflow: 'hidden', backgroundColor: colors.primaryLight },
});
