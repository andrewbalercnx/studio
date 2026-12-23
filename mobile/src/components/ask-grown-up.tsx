import { useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useApiClient, type AskKind, type AskView } from '../contexts/ApiClientContext';
import { colors, font } from '../theme';

const SAID: Record<AskView['status'], string> = {
  open: 'We told your grown-up. They will look soon!',
  declined: 'Your grown-up said maybe another day.',
  not_needed: 'Good news: you can make one now. Try again!',
};

/**
 * "Ask a grown-up": what a child sees when the plan has no stories or books left (402
 * `ENTITLEMENT_LIMIT`). No price and no link to buy: one button sends the ask (`POST /api/asks`) to
 * the parent home, and the screen says what happened. The web app's `AskGrownUp` does the same.
 */
export function AskGrownUp({ childId, kind }: { childId: string; kind: AskKind }) {
  const apiClient = useApiClient();
  const [state, setState] = useState<AskView['status'] | 'failed' | null>(null);
  const [sending, setSending] = useState(false);

  const ask = async () => {
    setSending(true);
    try {
      setState((await apiClient.asks.create(childId, kind)).status);
    } catch (e) {
      console.warn('Ask not sent', e);
      setState('failed');
    } finally {
      setSending(false);
    }
  };

  if (state && state !== 'failed') {
    return (
      <Text style={styles.said} accessibilityRole="text" testID="ask-grown-up-said">
        {SAID[state]}
      </Text>
    );
  }
  return (
    <View style={styles.box}>
      <Text style={styles.title}>{kind === 'books' ? 'No more books for now' : 'No more stories for now'}</Text>
      <TouchableOpacity style={styles.button} onPress={ask} disabled={sending} testID="ask-grown-up" accessibilityRole="button">
        {sending ? <ActivityIndicator color={colors.onPrimary} /> : <Text style={styles.buttonText}>✋ Ask a grown-up</Text>}
      </TouchableOpacity>
      {state === 'failed' && <Text style={styles.failed}>That didn&apos;t work. Try again in a moment.</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignItems: 'center', paddingHorizontal: 20, marginBottom: 16, gap: 10 },
  title: { fontSize: 18, fontFamily: font.heading, color: colors.ink, textAlign: 'center' },
  button: { backgroundColor: colors.primary, borderRadius: 16, paddingVertical: 14, paddingHorizontal: 28, minWidth: 220, alignItems: 'center' },
  buttonText: { color: colors.onPrimary, fontSize: 18, fontFamily: font.bold },
  said: { fontSize: 18, fontFamily: font.bold, color: colors.primaryText, textAlign: 'center', paddingHorizontal: 20, marginBottom: 16 },
  failed: { fontSize: 14, color: colors.primaryText, textAlign: 'center' },
});
