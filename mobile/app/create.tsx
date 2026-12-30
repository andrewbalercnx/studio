import { Scenery } from '../src/components/scenery';
import { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Image,
} from 'react-native';
import { useAuth } from '../src/contexts/AuthContext';
import type { CharacterView } from '@storypic/shared-types';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useChild } from '../src/contexts/ChildContext';
import { AskGrownUp } from '../src/components/ask-grown-up';
import {
  useApiClient,
  ApiError,
  kidSafeMessage,
  newIdempotencyKey,
  type CreationMode,
  type CreationModeId,
} from '../src/contexts/ApiClientContext';
import { colors, font } from '../src/theme';

/**
 * Choose how to make a story. The list comes from GET /api/creation-modes;
 * a tap starts the Story with POST /api/stories (one idempotency key per
 * mode, so a double tap or a retry starts one Story) and opens the play screen.
 */
export default function CreateScreen() {
  const router = useRouter();
  const { childId, childProfile } = useChild();
  const apiClient = useApiClient();

  const { user } = useAuth();
  const { friends } = useLocalSearchParams<{ friends?: string }>();
  const [open, setOpen] = useState(friends === '1');
  const [list, setList] = useState<CharacterView[]>();
  const [failed, setFailed] = useState(false);
  const [chosen, choose] = useState<string>();
  const visible = list?.filter(f => f.ownerUid === user?.uid && (f.childId === null || f.childId === childId)
    && (f.origin === 'parent' || f.keep === 'kept'));
  const friend = visible?.find(f => f.id === chosen);
  useEffect(() => {
    if (!open || !childId) return;
    let active = true;
    setFailed(false);
    apiClient.people.listCharacters({ childId })
      .then(data => { if (active) setList(data); })
      .catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [open, childId, apiClient]);

  const [modes, setModes] = useState<CreationMode[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState<CreationModeId | null>(null);
  const [error, setError] = useState<string | null>(null);
  // The plan has no stories left (402 ENTITLEMENT_LIMIT): the child can ask a grown-up instead.
  const [outOfStories, setOutOfStories] = useState(false);
  const keys = useRef(new Map<string, string>());

  useEffect(() => {
    loadModes();
  }, [childId]);

  const loadModes = async () => {
    setLoading(true);
    try {
      setModes(await apiClient.stories.listModes(childId));
      setError(null);
    } catch (e) {
      console.error('Error loading modes:', e);
      setError(kidSafeMessage(e));
    } finally {
      setLoading(false);
    }
  };

  const handleSelectMode = async (mode: CreationMode) => {
    if (!childId || creating) return;
    const keyName = `${childId}|${mode.modeId}|${friend?.id ?? ""}`;
    const idempotencyKey = keys.current.get(keyName) ?? newIdempotencyKey();
    keys.current.set(keyName, idempotencyKey);

    setCreating(mode.modeId);
    setError(null);
    try {
      const result = await apiClient.stories.create({ childId, modeId: mode.modeId, ...(friend && { castIds: [friend.id] }), idempotencyKey });
      router.push(`/play/${result.storyId}`);
    } catch (e) {
      console.error('Error starting story:', e);
      if (e instanceof ApiError && e.code === 'ENTITLEMENT_LIMIT') {
        setOutOfStories(true);
        return;
      }
      setError(kidSafeMessage(e));
    } finally {
      setCreating(null);
    }
  };

  const getModeIcon = (modeId: CreationModeId) => {
    switch (modeId) {
      case 'wizard':
        return '🧙';
      case 'freeplay':
      case 'guided':
        return '🌟';
      case 'friends':
        return '👫';
      case 'adventure':
        return '🧭';
      default:
        return '✨';
    }
  };

  const getModeColor = (modeId: CreationModeId) => {
    switch (modeId) {
      case 'wizard':
        return colors.primary;
      case 'freeplay':
        return colors.primary;
      case 'guided':
        return colors.danger;
      case 'friends':
        return colors.success;
      default:
        return colors.accent;
    }
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={colors.primaryText} />
        <Text style={styles.loadingText}>Loading story options...</Text>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <Scenery />
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <Text style={styles.backText}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Create a Story</Text>
        <View style={styles.headerSpacer} />
      </View>

      {/* Child Info */}
      <View style={styles.childInfo}>
        {childProfile?.likeness?.avatar ? (
          <Image source={{ uri: childProfile.likeness.avatar }} style={styles.childAvatar} />
        ) : (
          <View style={styles.childAvatarPlaceholder}>
            <Text style={styles.childAvatarInitial}>
              {childProfile?.displayName?.charAt(0)?.toUpperCase() || '?'}
            </Text>
          </View>
        )}
        <Text style={styles.childName}>
          {childProfile?.displayName}'s new story
        </Text>
      </View>

      {/* Mode Options */}
      <Text style={styles.sectionTitle}>How do you want to create your story?</Text>
      {error && <Text style={styles.errorText}>{error}</Text>}
      {outOfStories && childId && <AskGrownUp childId={childId} kind="stories" />}

      <ScrollView style={styles.scrollView} contentContainerStyle={styles.generatorGrid}>
        <View style={styles.friends}>
          <TouchableOpacity accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)}>
            <Text style={styles.friendsTitle}>My friends{friend ? ' · ' + friend.displayName : ''} {open ? '−' : '+'}</Text>
          </TouchableOpacity>
          {open && (failed ? <Text>Close and reopen to try again.</Text> : !visible ? <ActivityIndicator /> :
            !visible.length ? <Text>Your friends will appear here.</Text> :
            <>
              <Text style={styles.friendName}>Pick a friend, then choose how to start.</Text>
              <ScrollView horizontal contentContainerStyle={{ paddingVertical: 10 }}>
                {visible.map(f => (
                  <TouchableOpacity key={f.id} disabled={!!creating} accessibilityState={{selected: friend?.id === f.id}}
                    onPress={() => choose(friend?.id === f.id ? undefined : f.id)}
                    style={[styles.friend, friend?.id === f.id && { backgroundColor: colors.sun }]}>
                    {f.likeness.avatar ? <Image source={{uri: f.likeness.avatar}} style={styles.portrait} /> : <Text style={styles.friendsTitle}>{f.displayName.charAt(0)}</Text>}
                    <Text numberOfLines={2} style={styles.friendName}>{f.displayName}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </>)}
        </View>
        {modes.length === 0 && !error && (
          <Text style={styles.generatorDescription}>No story adventures available right now. Please ask a grown-up to check the settings.</Text>
        )}
        {!outOfStories && modes.map((mode) => {
          const color = getModeColor(mode.modeId);
          const icon = getModeIcon(mode.modeId);
          const isCreating = creating === mode.modeId;

          return (
            <TouchableOpacity
              key={mode.modeId}
              style={[styles.generatorCard, { borderColor: color }]}
              onPress={() => handleSelectMode(mode)}
              disabled={creating !== null}
            >
              {isCreating ? (
                <ActivityIndicator size="large" color={color} style={styles.generatorIcon} />
              ) : (
                <Text style={[styles.generatorIcon, { color }]}>{icon}</Text>
              )}
              {mode.recommended && <Text style={styles.recommended}>⭐ Recommended for first-timers</Text>}
              <Text style={styles.generatorName}>{mode.name}</Text>
              {!!mode.description && (
                <Text style={styles.generatorDescription} numberOfLines={3}>
                  {mode.description}
                </Text>
              )}
              {!!mode.guide?.about && <Text style={styles.generatorDescription}>{mode.guide.about}</Text>}
              {!!mode.guide?.howTo && <Text style={styles.generatorDescription}>💡 {mode.guide.howTo}</Text>}
              {isCreating && !!mode.loadingMessage && <Text style={styles.generatorDescription}>{mode.loadingMessage}</Text>}
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  friends: { width: '100%', backgroundColor: colors.paper, paddingHorizontal: 12, borderRadius: 24, marginBottom: 14 },
  friendsTitle: { textAlign: 'center', fontFamily: font.heading, color: colors.ink, fontSize: 19, paddingVertical: 12 },
  friend: { alignItems: 'center', padding: 6, width: 90, borderRadius: 20 },
  friendName: { color: colors.ink, fontFamily: font.bold, textAlign: 'center' },
  portrait: { width: 62, height: 62, borderRadius: 31 },
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.background,
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: colors.primaryText,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: colors.primaryLight,
  },
  backButton: {
    paddingVertical: 8,
    paddingRight: 16,
  },
  backText: {
    fontSize: 16,
    color: colors.primaryText,
    fontWeight: '600', fontFamily: font.bold,
  },
  headerTitle: {
    flex: 1,
    fontSize: 20,
    fontWeight: 'bold', fontFamily: font.heading,
    color: colors.ink,
    textAlign: 'center',
  },
  headerSpacer: {
    width: 60,
  },
  childInfo: {
    alignItems: 'center',
    paddingVertical: 24,
    backgroundColor: '#ffffff',
    marginBottom: 16,
  },
  childAvatar: {
    width: 80,
    height: 80,
    borderRadius: 40,
    marginBottom: 12,
    borderWidth: 3,
    borderColor: colors.primaryLight,
  },
  childAvatarPlaceholder: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: colors.primaryLight,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  childAvatarInitial: {
    fontSize: 32,
    fontWeight: 'bold', fontFamily: font.bold,
    color: colors.ink,
  },
  childName: {
    fontSize: 18,
    fontWeight: '600', fontFamily: font.bold,
    color: colors.ink,
  },
  sectionTitle: {
    fontSize: 16,
    color: colors.inkSoft,
    paddingHorizontal: 20,
    marginBottom: 16,
  },
  scrollView: {
    flex: 1,
  },
  generatorGrid: {
    paddingHorizontal: 16,
    paddingBottom: 24,
  },
  generatorCard: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 20,
    marginBottom: 16,
    alignItems: 'center',
    borderWidth: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  generatorIcon: {
    fontSize: 48,
    marginBottom: 12,
  },
  generatorName: {
    fontSize: 20,
    fontWeight: 'bold', fontFamily: font.bold,
    color: colors.ink,
    marginBottom: 8,
    textAlign: 'center',
  },
  recommended: {
    fontSize: 12,
    fontWeight: '600', fontFamily: font.bold,
    color: colors.ink,
    backgroundColor: colors.background,
    paddingHorizontal: 10,
    paddingVertical: 2,
    borderRadius: 10,
    overflow: 'hidden',
    marginBottom: 6,
  },
  errorText: {
    fontSize: 15,
    color: colors.primaryText,
    paddingHorizontal: 20,
    marginBottom: 12,
    textAlign: 'center',
  },
  generatorDescription: {
    fontSize: 14,
    color: colors.inkSoft,
    textAlign: 'center',
    lineHeight: 20,
  },
});
