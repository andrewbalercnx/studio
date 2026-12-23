import { useEffect, useState } from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import type { StoryTurnView, TurnIconKey, TurnOptionView } from '@storypic/api-client';
import { Icon } from './brand';
import { useTurnVoice } from '../lib/turn-voice';
import { colors, font } from '../theme';

/**
 * A story turn a child who cannot read can play, as on the web (`src/components/creation/picture-turn.tsx`):
 * the question and one card per choice, each in its own colour with its own shape (circle, triangle,
 * star), so "the blue one" works for a child who knows no letters.
 *
 * While the turn carries narration (the parent turned on spoken story choices; decided on the server):
 *   - the question is read aloud as the turn arrives;
 *   - tapping a card reads it aloud and lifts it, and the others dim;
 *   - tapping it again, or the big "This one!" under it, chooses it.
 * Without narration a tap chooses, as for a child who reads.
 */

/** Every icon key the server can pick, as a picture. */
const ICONS: Record<TurnIconKey, string> = {
  animal: '🐾', bird: '🐦', boat: '⛵', book: '📖', bug: '🐞', cake: '🎂', castle: '🏰', cat: '🐱', cave: '🕳️',
  cloud: '☁️', crown: '👑', dog: '🐶', door: '🚪', dragon: '🐉', fish: '🐟', flower: '🌼', food: '🍎',
  friends: '🧑‍🤝‍🧑', ghost: '👻', gift: '🎁', hide: '🙈', home: '🏠', key: '🔑', light: '💡', look: '👀',
  magic: '✨', map: '🗺️', moon: '🌙', mountain: '⛰️', music: '🎵', party: '🎉', plane: '✈️', rabbit: '🐰',
  rain: '🌧️', robot: '🤖', rocket: '🚀', run: '🏃', snow: '❄️', star: '⭐', sun: '☀️', train: '🚂', car: '🚗',
  treasure: '💎', tree: '🌳', water: '💧',
};

const LOOKS = [
  { card: colors.primaryLight, edge: colors.sunEdge, ink: colors.primaryText, shape: '●', shapeName: 'circle' },
  { card: colors.skyTint, edge: colors.accentText, ink: colors.accentText, shape: '▲', shapeName: 'triangle' },
  { card: colors.leafTint, edge: colors.leafText, ink: colors.leafText, shape: '★', shapeName: 'star' },
];

function Picture({ option, ink }: { option: TurnOptionView; ink: string }) {
  const picture = option.picture;
  if (picture?.kind === 'cast') {
    return picture.avatarUrl ? (
      <Image source={{ uri: picture.avatarUrl }} style={styles.avatar} />
    ) : (
      <View style={[styles.avatar, styles.avatarEmpty]}>
        <Text style={[styles.avatarInitial, { color: ink }]}>{option.display.trim().charAt(0).toUpperCase()}</Text>
      </View>
    );
  }
  if (picture?.kind === 'icon') return <Text style={styles.icon}>{ICONS[picture.icon] ?? '⭐'}</Text>;
  return null;
}

export function PictureTurn({
  turn,
  disabled,
  onChoose,
}: {
  turn: StoryTurnView;
  disabled: boolean;
  onChoose: (optionId: string) => void;
}) {
  const narration = turn.narration ?? null;
  const readAloud = narration !== null;
  const options = turn.options ?? [];
  const prompt = turn.promptDisplay ?? '';
  const { say, stop, speaking } = useTurnVoice();
  const [picked, setPicked] = useState<string | null>(null);

  // The storyteller reads the question as the turn arrives (the screen keys this by turn index).
  useEffect(() => {
    if (readAloud) say('prompt', prompt, narration?.promptUrl ?? null);
    return stop;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const choose = (optionId: string) => {
    stop();
    onChoose(optionId);
  };

  const tap = (option: TurnOptionView) => {
    if (disabled) return;
    if (!readAloud || picked === option.id) return choose(option.id);
    setPicked(option.id);
    say(option.id, option.display, narration?.optionUrls[option.id] ?? null);
  };

  return (
    <View style={styles.wrap}>
      <View style={styles.promptRow}>
        <Text style={[styles.prompt, speaking === 'prompt' && styles.speaking]} testID="story-prompt">
          {prompt}
        </Text>
        {readAloud && (
          <TouchableOpacity
            style={styles.hear}
            onPress={() => say('prompt', prompt, narration?.promptUrl ?? null)}
            accessibilityRole="button"
            accessibilityLabel="Hear it again"
            testID="story-hear-prompt"
          >
            <Icon name="sound" size={32} color={colors.onPrimary} />
          </TouchableOpacity>
        )}
      </View>

      {options.map((option, i) => {
        const look = LOOKS[i % LOOKS.length];
        const isPicked = picked === option.id;
        return (
          <View key={option.id} style={[styles.option, picked && !isPicked && styles.dimmed]}>
            <TouchableOpacity
              style={[
                styles.card,
                { backgroundColor: look.card, borderColor: isPicked ? colors.ink : look.edge },
                isPicked && styles.cardPicked,
              ]}
              disabled={disabled}
              onPress={() => tap(option)}
              accessibilityRole="button"
              accessibilityLabel={`${option.display} (the ${look.shapeName})`}
              accessibilityState={readAloud ? { selected: isPicked } : undefined}
              testID="story-option"
            >
              <Text style={[styles.shape, { color: look.ink }]}>{look.shape}</Text>
              <Picture option={option} ink={look.ink} />
              <Text style={[styles.optionText, speaking === option.id && styles.speaking]}>{option.display}</Text>
            </TouchableOpacity>
            {readAloud && isPicked && (
              <TouchableOpacity
                style={styles.choose}
                disabled={disabled}
                onPress={() => choose(option.id)}
                accessibilityRole="button"
                testID="story-option-choose"
              >
                <Text style={styles.chooseText}>✓ This one!</Text>
              </TouchableOpacity>
            )}
          </View>
        );
      })}

      {readAloud && !picked && <Text style={styles.hint}>Tap to hear it. Tap again to pick it.</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 16, paddingHorizontal: 20 },
  promptRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  prompt: { flex: 1, fontSize: 24, lineHeight: 32, fontFamily: font.heading, color: colors.ink },
  speaking: { backgroundColor: colors.sun, borderRadius: 8 },
  hear: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.primary,
    borderBottomWidth: 5,
    borderBottomColor: colors.primaryEdge,
    alignItems: 'center',
    justifyContent: 'center',
  },
  option: { gap: 10 },
  dimmed: { opacity: 0.4 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 96,
    borderRadius: 28,
    borderWidth: 4,
    borderBottomWidth: 8,
    padding: 14,
  },
  cardPicked: { transform: [{ translateY: -6 }] },
  shape: { position: 'absolute', top: 8, right: 12, fontSize: 22 },
  avatar: { width: 80, height: 80, borderRadius: 40, borderWidth: 4, borderColor: colors.white },
  avatarEmpty: { backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center' },
  avatarInitial: { fontSize: 36, fontFamily: font.heading },
  icon: { fontSize: 56, width: 80, textAlign: 'center' },
  optionText: { flex: 1, fontSize: 20, lineHeight: 27, fontFamily: font.heading, color: colors.ink, paddingRight: 24 },
  choose: {
    minHeight: 72,
    borderRadius: 36,
    backgroundColor: colors.go,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chooseText: { fontSize: 28, fontFamily: font.heading, color: colors.white },
  hint: { textAlign: 'center', fontSize: 18, fontFamily: font.bold, color: colors.primaryText },
});
