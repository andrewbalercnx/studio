import { storySetting } from '../../../packages/shared-types/src/story-setting';
import { Scenery } from '../../src/components/scenery';
import { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Image,
  Alert,
  TextInput,
} from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Audio } from 'expo-av';
import { useChild } from '../../src/contexts/ChildContext';
import { WaitingAnimation } from '../../src/components/waiting-animation';
import { PictureTurn } from '../../src/components/picture-turn';
import {
  useApiClient,
  ApiError,
  kidSafeMessage,
  newIdempotencyKey,
  type ChildInput,
  type StoryTurn,
  type StoryView,
} from '../../src/contexts/ApiClientContext';
import { colors, font } from '../../src/theme';

/** Modes whose engine also takes a typed idea where it offers choices. */
const RETRY_DELAYS_MS = [1500, 3000, 5000, 8000];
const POLL_MS = 2500;
/** The waiting animation's size, the same as the avatar it stands in for. */
const WAITING_SIZE = 120;
/** How long the introduction of a new character waits for its avatar before letting the child go on. */
const AVATAR_WAIT_MS = 45_000;

function latestPrompt(turns: StoryTurn[]): StoryTurn | null {
  const latest = turns.reduce<StoryTurn | null>((acc, t) => (acc === null || t.index > acc.index ? t : acc), null);
  return latest && latest.role === 'ai' && latest.kind === 'prompt' ? latest : null;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Make a story, turn by turn, in any mode (slice 5.4). The Story and its
 * turns come from GET /api/stories/{id} (the app is API-only); each answer
 * goes to POST /api/stories/{id}/turns with one idempotency key per answer,
 * repeated on a retry. The latest turn says what it expects: a choice, typed
 * text, or a pick of who comes along.
 */
export default function PlayScreen() {
  const router = useRouter();
  const { storyId } = useLocalSearchParams<{ storyId: string }>();
  const { childProfile } = useChild();
  const apiClient = useApiClient();

  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [story, setStory] = useState<StoryView | null>(null);
  const [turns, setTurns] = useState<StoryTurn[]>([]);
  const [error, setError] = useState<{ message: string; retry: (() => void) | null } | null>(null);
  const [text, setText] = useState('');
  const [picked, setPicked] = useState<Set<string>>(new Set());
  // Characters the child has already met on this screen (each is introduced once).
  const [met, setMet] = useState<Set<string>>(new Set());
  const [avatarWaitOver, setAvatarWaitOver] = useState(false);
  // At the end: how many of the story's new characters the child has answered "Keep as a friend?" for.
  const [friendsAnswered, setFriendsAnswered] = useState(0);
  const keys = useRef(new Map<string, string>());
  const inFlight = useRef<string | null>(null);

  const load = useCallback(async () => {
    if (!storyId) return;
    try {
      const result = await apiClient.stories.get(storyId);
      setStory(result.story);
      setTurns(result.turns);
      setError(null);
    } catch (e) {
      console.error('Error loading story:', e);
      setError({ message: kidSafeMessage(e), retry: () => load() });
    } finally {
      setLoading(false);
    }
  }, [apiClient, storyId]);

  useEffect(() => {
    load();
  }, [load]);

  const prompt = latestPrompt(turns);
  // A turn that created characters introduces each one before its prompt.
  const toMeet = prompt?.introducedCast?.find((id) => !met.has(id)) ?? null;
  const newcomer = toMeet ? story?.cast.find((c) => c.castId === toMeet) ?? null : null;
  const waitingForAvatar = !!toMeet && !newcomer?.avatarUrl && !avatarWaitOver;

  // Its avatar is drawn in the background: ask again until it arrives (or the wait is over).
  useEffect(() => {
    setAvatarWaitOver(false);
    if (!toMeet) return;
    const timer = setTimeout(() => setAvatarWaitOver(true), AVATAR_WAIT_MS);
    return () => clearTimeout(timer);
  }, [toMeet]);
  useEffect(() => {
    if (!waitingForAvatar) return;
    const timer = setInterval(() => load(), POLL_MS);
    return () => clearInterval(timer);
  }, [waitingForAvatar, load]);

  // A new prompt: start the cast pick from the mode's suggestions (the hero always comes).
  useEffect(() => {
    if (prompt?.expects === 'castPick' && story) {
      setPicked(new Set([story.childId, ...(prompt.options ?? []).filter((o) => o.preselected).map((o) => o.id)]));
    }
    setText('');
  }, [prompt?.index]);

  // Finishing: the server adds the title; poll until the Story is complete.
  useEffect(() => {
    if (story?.status !== 'finishing') return;
    const timer = setInterval(() => load(), POLL_MS);
    return () => clearInterval(timer);
  }, [story?.status, load]);

  // Complete: first "Keep X as a friend?" for each character the story made (from the server), then the story.
  const newFriend = story?.status === 'complete' ? story.newFriends[friendsAnswered] ?? null : null;
  useEffect(() => {
    if (story?.status === 'complete' && storyId && !newFriend) router.replace(`/story/${storyId}`);
  }, [story?.status, storyId, newFriend]);

  // The question is read aloud; the answers are pictures, so a child who cannot read can answer.
  useEffect(() => {
    if (!newFriend) return;
    let sound: Audio.Sound | null = null;
    let cancelled = false;
    (async () => {
      try {
        const url = await apiClient.speak(`Keep ${newFriend.displayName} as a friend?`);
        if (cancelled) return;
        await Audio.setAudioModeAsync({ playsInSilentModeIOS: true });
        sound = (await Audio.Sound.createAsync({ uri: url }, { shouldPlay: true })).sound;
        if (cancelled) await sound.unloadAsync();
      } catch {
        // The question is on screen too; no sound is no problem.
      }
    })();
    return () => {
      cancelled = true;
      sound?.unloadAsync().catch(() => undefined);
    };
  }, [newFriend?.id]);

  const answerFriend = async (keep: boolean) => {
    if (!newFriend) return;
    setSending(true);
    // A failed answer is no answer: the character is simply not kept.
    await apiClient.people.keepFriend(newFriend.id, keep).catch((e) => console.warn('Keep friend not saved', e));
    setSending(false);
    setFriendsAnswered((n) => n + 1);
  };

  const send = async (promptIndex: number, input: ChildInput) => {
    if (!storyId) return;
    const signature = `${promptIndex}|${JSON.stringify(input)}`;
    if (inFlight.current === signature) return; // a double tap while the first request runs
    inFlight.current = signature;
    const idempotencyKey = keys.current.get(signature) ?? newIdempotencyKey();
    keys.current.set(signature, idempotencyKey);
    setSending(true);
    setError(null);
    try {
      for (let attempt = 0; ; attempt++) {
        try {
          await apiClient.stories.sendTurn(storyId, input, idempotencyKey);
          break;
        } catch (e) {
          // The server is still working on this same answer: wait, then ask again with the same key.
          if (!(e instanceof ApiError) || e.code !== 'TURN_IN_PROGRESS' || attempt >= RETRY_DELAYS_MS.length) throw e;
          await sleep(RETRY_DELAYS_MS[attempt]);
        }
      }
      await load();
    } catch (e) {
      console.error('Error sending answer:', e);
      const conflict = e instanceof ApiError && (e.code === 'TURN_CONFLICT' || e.code === 'STORY_NOT_CREATING');
      if (conflict) await load();
      setError({ message: kidSafeMessage(e), retry: conflict ? null : () => send(promptIndex, input) });
    } finally {
      inFlight.current = null;
      setSending(false);
    }
  };

  const handleCancel = () => {
    Alert.alert('Leave Story?', 'Keep it for later in My Stories, or put it away. A grown-up can give it back.', [
      { text: 'Keep Playing', style: 'cancel' },
      { text: 'Keep for later', onPress: () => router.back() },
      {
        text: 'Put it away',
        style: 'destructive',
        onPress: async () => {
          if (storyId) await apiClient.stories.hide(storyId).catch((e) => console.error('Error hiding story:', e));
          router.back();
        },
      },
    ]);
  };

  const retryFinish = async () => {
    if (!storyId) return;
    setSending(true);
    try {
      await apiClient.stories.retryFinish(storyId);
      await load();
    } catch (e) {
      setError({ message: kidSafeMessage(e), retry: null });
    } finally {
      setSending(false);
    }
  };

  const companions = story?.cast.filter(c => c.role === 'supporting' && c.avatarUrl).slice(0, 2) ?? [];
  const avatar = childProfile?.likeness?.avatar ? (
    <Image source={{ uri: childProfile.likeness.avatar }} style={styles.loadingAvatar} />
  ) : (
    <View style={styles.loadingAvatarPlaceholder}>
      <Text style={styles.loadingAvatarText}>{childProfile?.displayName?.charAt(0)?.toUpperCase() || '?'}</Text>
    </View>
  );

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <Scenery place={storySetting(turns)} />
        <View style={styles.avatarContainer}>{avatar}</View>
        <Text style={styles.loadingTitle}>Setting up your story...</Text>
        <ActivityIndicator size="large" color={colors.primaryText} style={styles.spinner} />
      </View>
    );
  }

  if (!story) {
    return (
      <View style={styles.errorContainer}>
        <Text style={styles.errorIcon}>📖</Text>
        <Text style={styles.errorTitle}>We couldn't find this story</Text>
        {error?.retry && (
          <TouchableOpacity style={styles.retryButton} onPress={error.retry}>
            <Text style={styles.retryButtonText}>Try Again</Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity style={styles.backLinkButton} onPress={() => router.back()}>
          <Text style={styles.backLinkText}>Go Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (newFriend) {
    return (
      <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
        <Scenery place={storySetting(turns)} />
        <View style={styles.introContainer} testID="keep-friend">
          {newFriend.avatarUrl ? (
            <Image source={{ uri: newFriend.avatarUrl }} style={styles.loadingAvatar} />
          ) : (
            <View style={styles.loadingAvatarPlaceholder}>
              <Text style={styles.loadingAvatarText}>{newFriend.displayName.charAt(0).toUpperCase()}</Text>
            </View>
          )}
          <Text style={styles.introTitle}>Keep {newFriend.displayName} as a friend?</Text>
          <View style={styles.keepRow}>
            <TouchableOpacity
              style={[styles.keepButton, styles.keepYes]}
              disabled={sending}
              onPress={() => answerFriend(true)}
              accessibilityLabel={`Keep ${newFriend.displayName}`}
            >
              <Text style={styles.keepIcon}>❤️</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.keepButton, styles.keepNo]}
              disabled={sending}
              onPress={() => answerFriend(false)}
              accessibilityLabel={`Wave goodbye to ${newFriend.displayName}`}
            >
              <Text style={styles.keepIcon}>👋</Text>
            </TouchableOpacity>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  if (story.status === 'finishing' || story.status === 'complete') {
    return (
      <View style={styles.loadingContainer}>
        <Scenery place={storySetting(turns)} />
        <View style={styles.avatarContainer}>{avatar}</View>
        <Text style={styles.loadingTitle}>Adding the finishing touches!</Text>
        <ActivityIndicator size="large" color={colors.primaryText} style={styles.spinner} />
      </View>
    );
  }

  if (story.status === 'failed') {
    return (
      <View style={styles.errorContainer}>
        <Text style={styles.errorIcon}>🧙</Text>
        <Text style={styles.errorTitle}>Your story got a bit stuck</Text>
        <Text style={styles.errorText}>Don&apos;t worry — your story is safe. Let&apos;s try finishing it again!</Text>
        <TouchableOpacity style={styles.retryButton} onPress={retryFinish} disabled={sending}>
          <Text style={styles.retryButtonText}>Try Again</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.backLinkButton} onPress={() => router.back()}>
          <Text style={styles.backLinkText}>Go Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.errorContainer}>
        <Text style={styles.errorIcon}>🧙</Text>
        <Text style={styles.errorTitle}>The storyteller needs a moment!</Text>
        <Text style={styles.errorText}>{error.message}</Text>
        {error.retry && (
          <TouchableOpacity style={styles.retryButton} onPress={error.retry} disabled={sending}>
            <Text style={styles.retryButtonText}>Try Again</Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity style={styles.backLinkButton} onPress={() => setError(null)}>
          <Text style={styles.backLinkText}>Back to the question</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (toMeet && !sending) {
    const name = newcomer?.displayName ?? 'a new friend';
    return (
      <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
        <Scenery place={storySetting(turns)} />
        <ScrollView contentContainerStyle={styles.introContainer}>
          <Text style={styles.introBadge}>New character</Text>
          <Text style={styles.introTitle}>Meet {name}!</Text>
          {newcomer?.avatarUrl ? (
            <Image source={{ uri: newcomer.avatarUrl }} style={styles.loadingAvatar} />
          ) : (
            <View style={styles.loadingAvatarPlaceholder}>
              {waitingForAvatar ? <ActivityIndicator size="large" color={colors.primaryText} /> : <Text style={styles.loadingAvatarText}>{name.charAt(0).toUpperCase()}</Text>}
            </View>
          )}
          {!!newcomer?.description && <Text style={styles.introDescription}>{newcomer.description}</Text>}
          <TouchableOpacity
            style={[styles.retryButton, waitingForAvatar && styles.buttonDisabled]}
            disabled={waitingForAvatar}
            onPress={() => setMet((current) => new Set(current).add(toMeet))}
          >
            <Text style={styles.retryButtonText}>Continue the adventure</Text>
          </TouchableOpacity>
          {waitingForAvatar && <Text style={styles.introHint}>Wait a moment while we draw your new friend&apos;s picture…</Text>}
        </ScrollView>
      </SafeAreaView>
    );
  }

  const options = prompt?.options ?? [];
  const expects = prompt?.expects ?? (options.length > 0 ? 'choice' : 'text');
  const progress = prompt?.progress ?? null;
  const totalDots = progress?.of ?? 0;

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <Scenery place={storySetting(turns)} />
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={handleCancel} style={styles.cancelButton}>
          <Text style={styles.cancelText}>✕</Text>
        </TouchableOpacity>
        <View style={styles.progress}>
          {Array.from({ length: totalDots }).map((_, i) => (
            <View
              key={i}
              style={[
                styles.progressDot,
                !!progress && i < progress.step - 1 && styles.progressDotFilled,
                !!progress && i === progress.step - 1 && styles.progressDotActive,
              ]}
            />
          ))}
          {!totalDots && !!progress && <Text style={styles.progressText}>Step {progress.step}</Text>}
        </View>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView style={styles.content} contentContainerStyle={styles.contentContainer} keyboardShouldPersistTaps="handled">
        <View style={styles.avatarSection}>
          {companions[0] && <Image accessibilityLabel={companions[0].displayName} source={{ uri: companions[0].avatarUrl! }} style={styles.friend} />}
          {sending || !prompt ? <WaitingAnimation childId={story.childId} size={WAITING_SIZE} fallback={avatar} /> : avatar}
          {companions[1] && <Image accessibilityLabel={companions[1].displayName} source={{ uri: companions[1].avatarUrl! }} style={styles.friend} />}
        </View>

        {sending || !prompt ? (
          <View style={styles.processingContainer}>
            <ActivityIndicator size="large" color={colors.primaryText} />
            <Text style={styles.processingText}>The storyteller is thinking...</Text>
          </View>
        ) : (
          <>
            {expects !== 'choice' && (
              <View style={styles.questionContainer}>
                <Text style={styles.questionText}>{prompt.promptDisplay}</Text>
              </View>
            )}

            {expects === 'castPick' ? (
              <View style={styles.choicesContainer}>
                {options.map((option) => {
                  const isHero = option.id === story.childId;
                  const on = picked.has(option.id);
                  return (
                    <TouchableOpacity
                      key={option.id}
                      style={[styles.choiceButton, on && styles.choiceButtonOn]}
                      disabled={isHero}
                      onPress={() =>
                        setPicked((current) => {
                          const next = new Set(current);
                          if (next.has(option.id)) next.delete(option.id);
                          else next.add(option.id);
                          return next;
                        })
                      }
                    >
                      <Text style={styles.choiceLabel}>{on ? '✓' : ''}</Text>
                      <Text style={styles.choiceText}>{option.display}</Text>
                    </TouchableOpacity>
                  );
                })}
                <TouchableOpacity style={styles.retryButton} onPress={() => send(prompt.index, { kind: 'castPick', castIds: [...picked] })}>
                  <Text style={styles.retryButtonText}>Let&apos;s go!</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View style={styles.choicesContainer}>
                {expects === 'choice' && (
                  <PictureTurn
                    key={prompt.index}
                    turn={prompt}
                    disabled={sending}
                    onChoose={(optionId) => send(prompt.index, { kind: 'choice', optionId })}
                  />
                )}
                {(expects === 'text' || prompt?.acceptsText) && (
                  <View style={styles.textInputContainer}>
                    <TextInput
                      style={styles.textInput}
                      value={text}
                      onChangeText={setText}
                      placeholder={expects === 'text' ? 'Type your idea here…' : 'Something else? Type your own idea'}
                      maxLength={500}
                      multiline
                    />
                    <TouchableOpacity
                      style={[styles.retryButton, !text.trim() && styles.buttonDisabled]}
                      disabled={!text.trim()}
                      onPress={() => send(prompt.index, { kind: 'text', text: text.trim() })}
                    >
                      <Text style={styles.retryButtonText}>Send my idea</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  keepRow: { flexDirection: 'row', gap: 32, marginTop: 24 },
  keepButton: { width: 96, height: 96, borderRadius: 48, alignItems: 'center', justifyContent: 'center' },
  keepYes: { backgroundColor: '#fde2e7' },
  keepNo: { backgroundColor: '#fff', borderWidth: 4, borderColor: colors.border },
  keepIcon: { fontSize: 44 },
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.background,
    padding: 40,
  },
  avatarContainer: {
    marginBottom: 24,
  },
  loadingAvatar: {
    width: 120,
    height: 120,
    borderRadius: 60,
    borderWidth: 4,
    borderColor: colors.primary,
  },
  loadingAvatarPlaceholder: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: colors.primaryLight,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 4,
    borderColor: colors.primary,
  },
  loadingAvatarText: {
    fontSize: 48,
    fontWeight: 'bold', fontFamily: font.bold,
    color: colors.ink,
  },
  loadingTitle: {
    fontSize: 20,
    fontWeight: '600', fontFamily: font.bold,
    color: colors.ink,
    marginBottom: 16,
    textAlign: 'center',
  },
  spinner: {
    marginTop: 8,
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.background,
    padding: 40,
  },
  errorIcon: {
    fontSize: 64,
    marginBottom: 16,
  },
  errorTitle: {
    fontSize: 24,
    fontWeight: 'bold', fontFamily: font.bold,
    color: colors.ink,
    marginBottom: 8,
  },
  errorText: {
    fontSize: 16,
    color: colors.primaryText,
    textAlign: 'center',
    marginBottom: 24,
  },
  retryButton: {
    backgroundColor: colors.primary,
    paddingHorizontal: 32,
    paddingVertical: 14,
    borderRadius: 12,
  },
  retryButtonText: {
    color: colors.onPrimary,
    fontSize: 16,
    fontWeight: '600', fontFamily: font.bold,
  },
  backLinkButton: {
    marginTop: 16,
    paddingVertical: 8,
  },
  backLinkText: {
    color: colors.ink,
    fontSize: 16,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.8)',
  },
  cancelButton: {
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  cancelText: {
    fontSize: 24,
    color: colors.inkFaint,
  },
  progress: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
  },
  progressDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: colors.border,
  },
  progressDotFilled: {
    backgroundColor: colors.success,
  },
  progressDotActive: {
    backgroundColor: colors.primary,
    transform: [{ scale: 1.2 }],
  },
  headerSpacer: {
    width: 40,
  },
  content: {
    flex: 1,
  },
  contentContainer: {
    padding: 20,
    paddingBottom: 40,
  },
  friend: { width: 52, height: 52, borderRadius: 26, borderWidth: 3, borderColor: colors.paper },
  avatarSection: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
    alignItems: 'center',
    marginBottom: 32,
  },
  avatar: {
    width: 100,
    height: 100,
    borderRadius: 50,
    borderWidth: 4,
    borderColor: '#ffffff',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 8,
  },
  avatarPlaceholder: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: colors.primaryLight,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 4,
    borderColor: '#ffffff',
  },
  avatarInitial: {
    fontSize: 40,
    fontWeight: 'bold', fontFamily: font.bold,
    color: colors.ink,
  },
  processingContainer: {
    alignItems: 'center',
    paddingVertical: 40,
  },
  processingText: {
    fontSize: 18,
    color: colors.ink,
    marginTop: 16,
  },
  questionContainer: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 24,
    marginBottom: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  questionText: {
    fontSize: 22,
    fontWeight: '600', fontFamily: font.bold,
    color: colors.ink,
    textAlign: 'center',
    lineHeight: 32,
  },
  choicesContainer: {
    gap: 12,
  },
  choiceButton: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 20,
    flexDirection: 'row',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 3,
    borderWidth: 2,
    borderColor: colors.border,
    marginBottom: 12,
  },
  choiceLabel: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.primary,
    color: colors.onPrimary,
    fontSize: 16,
    fontWeight: 'bold', fontFamily: font.bold,
    textAlign: 'center',
    lineHeight: 36,
    marginRight: 16,
    overflow: 'hidden',
  },
  choiceText: {
    flex: 1,
    fontSize: 18,
    color: colors.ink,
    lineHeight: 24,
  },
  choiceButtonOn: {
    borderColor: colors.primary,
    backgroundColor: colors.paper,
  },
  progressText: {
    fontSize: 14,
    color: colors.ink,
  },
  textInputContainer: {
    marginTop: 12,
    gap: 12,
  },
  textInput: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    borderWidth: 2,
    borderColor: colors.primaryLight,
    padding: 16,
    fontSize: 18,
    minHeight: 80,
    textAlignVertical: 'top',
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  introContainer: {
    margin: 16,
    backgroundColor: colors.paper,
    borderRadius: 28,
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
    gap: 16,
  },
  introBadge: {
    backgroundColor: colors.primaryLight,
    color: colors.ink,
    fontSize: 13,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
    overflow: 'hidden',
  },
  introTitle: {
    fontSize: 28,
    fontWeight: 'bold', fontFamily: font.bold,
    color: colors.ink,
    textAlign: 'center',
  },
  introDescription: {
    fontSize: 18,
    color: colors.ink,
    textAlign: 'center',
    lineHeight: 26,
  },
  introHint: {
    fontSize: 13,
    color: colors.primaryText,
    textAlign: 'center',
  },
  noOptionsContainer: {
    alignItems: 'center',
    paddingVertical: 20,
  },
  noOptionsText: {
    fontSize: 16,
    color: colors.inkSoft,
    marginBottom: 16,
  },
});
