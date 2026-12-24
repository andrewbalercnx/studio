import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { ApiError, useApiClient } from '../contexts/ApiClientContext';
import { colors, font } from '../theme';

/**
 * The grown-up door on mobile: the family's parent PIN, checked by `POST /api/parent/verify-pin`
 * (the same check, and the same lockout, as the web PIN box). Switching child and signing out go
 * through it, as on the web. A family with no PIN yet has nothing to check, so it lets them through.
 */
export function PinPrompt({
  visible,
  reason,
  onUnlocked,
  onCancel,
}: {
  visible: boolean;
  /** What the PIN is for, e.g. "to switch child". */
  reason: string;
  onUnlocked: () => void;
  onCancel: () => void;
}) {
  const apiClient = useApiClient();
  const [pin, setPin] = useState('');
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (visible) {
      setPin('');
      setError(null);
    }
  }, [visible]);

  const check = async () => {
    if (!/^\d{4}$/.test(pin)) {
      setError('The PIN is 4 numbers.');
      return;
    }
    setChecking(true);
    setError(null);
    try {
      if (await apiClient.verifyPin(pin)) {
        onUnlocked();
      } else {
        setPin('');
        setError("That PIN isn't right.");
      }
    } catch (e) {
      if (e instanceof ApiError && e.code === 'PIN_NOT_SET') {
        onUnlocked();
      } else if (e instanceof ApiError && e.code === 'PIN_LOCKED') {
        setError(e.message || 'Too many tries. Wait a few minutes, then try again.');
      } else {
        setError("We couldn't check the PIN. Try again in a moment.");
      }
    } finally {
      setChecking(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.backdrop}>
        <View style={styles.card} testID="pin-prompt">
          <Text style={styles.title}>Grown-ups only</Text>
          <Text style={styles.body}>Enter your parent PIN {reason}.</Text>
          <TextInput
            style={styles.input}
            value={pin}
            onChangeText={(text) => setPin(text.replace(/\D/g, '').slice(0, 4))}
            keyboardType="number-pad"
            secureTextEntry
            maxLength={4}
            autoFocus
            onSubmitEditing={check}
            accessibilityLabel="Parent PIN"
            testID="pin-prompt-input"
          />
          {error && <Text style={styles.error}>{error}</Text>}
          <View style={styles.row}>
            <TouchableOpacity style={[styles.button, styles.cancel]} onPress={onCancel} disabled={checking}>
              <Text style={styles.cancelText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.button, styles.unlock]} onPress={check} disabled={checking} testID="pin-prompt-unlock">
              {checking ? <ActivityIndicator color={colors.onPrimary} /> : <Text style={styles.unlockText}>Unlock</Text>}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', padding: 24 },
  card: { backgroundColor: colors.surface, borderRadius: 20, padding: 24, gap: 12 },
  title: { fontSize: 22, fontFamily: font.heading, color: colors.ink, textAlign: 'center' },
  body: { fontSize: 16, fontFamily: font.regular, color: colors.inkSoft, textAlign: 'center' },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingVertical: 12,
    fontSize: 28,
    letterSpacing: 12,
    textAlign: 'center',
    color: colors.ink,
  },
  error: { fontSize: 14, fontFamily: font.regular, color: colors.dangerDark, textAlign: 'center' },
  row: { flexDirection: 'row', gap: 12, marginTop: 4 },
  button: { flex: 1, minHeight: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  cancel: { backgroundColor: colors.background },
  cancelText: { fontSize: 16, fontFamily: font.bold, color: colors.inkSoft },
  unlock: { backgroundColor: colors.primary },
  unlockText: { fontSize: 16, fontFamily: font.bold, color: colors.onPrimary },
});
