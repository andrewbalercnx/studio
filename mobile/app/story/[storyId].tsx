import { Scenery } from '../../src/components/scenery';
import { useState, useEffect, useRef } from 'react';
import * as Speech from 'expo-speech';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Image,
} from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useApiClient, type BookListItem, type StoryView } from '../../src/contexts/ApiClientContext';
import { bookStatusLabel } from '../../src/lib/books';
import { useChild } from '../../src/contexts/ChildContext';
import { Icon } from '../../src/components/brand';
import { colors, font } from '../../src/theme';

/**
 * Read a finished Story (GET /api/stories/{id}: title and text with names
 * resolved on the server), see the Books made from it (GET /api/books?storyId)
 * and make a new one. A Story still being made opens the play screen.
 *
 * Read to me reads the Story aloud a page at a time (`StoryView.pages`, split on the server), lighting
 * up the page being read, in the phone's voice. It starts on when the child's "Read to me"
 * (`autoReadAloud`) is on, as in the web reader.
 */
export default function StoryScreen() {
  const router = useRouter();
  const { storyId } = useLocalSearchParams<{ storyId: string }>();
  const apiClient = useApiClient();

  const [story, setStory] = useState<StoryView | null>(null);
  const [books, setBooks] = useState<BookListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const { childProfile } = useChild();
  const [readToMe, setReadToMe] = useState<boolean | null>(null);
  const [reading, setReading] = useState(0);
  const run = useRef(0);

  useEffect(() => {
    loadStory();
  }, [storyId]);

  const pages = story?.status === 'complete' && story.text ? (story.pages.length > 0 ? story.pages : story.text.split(/\n\s*\n/)) : [];
  const readingOn = (readToMe ?? childProfile?.autoReadAloud === true) && pages.length > 0;

  // Read the current page, then go on to the next; stop after the last one.
  useEffect(() => {
    Speech.stop();
    if (!readingOn) return;
    const mine = ++run.current;
    const text = pages[reading];
    if (text === undefined) {
      setReadToMe(false);
      setReading(0);
      return;
    }
    Speech.speak(text, {
      rate: 0.9,
      pitch: 1.1,
      onDone: () => {
        if (run.current === mine) setReading((i) => i + 1);
      },
    });
    return () => {
      run.current += 1;
      Speech.stop();
    };
  }, [readingOn, reading, pages.length]);

  const loadStory = async () => {
    if (!storyId) return;
    try {
      const [result, storyBooks] = await Promise.all([
        apiClient.stories.get(storyId),
        // A missing Books list only hides the Books section; the story still reads.
        apiClient.books.list({ storyId }).catch(() => [] as BookListItem[]),
      ]);
      setStory(result.story);
      setBooks(storyBooks);
    } catch (e) {
      console.error('Error loading story:', e);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={colors.primaryText} />
        <Text style={styles.loadingText}>Loading story...</Text>
      </View>
    );
  }

  if (!story) {
    return (
      <View style={styles.errorContainer}>
        <Text style={styles.errorIcon}>📖</Text>
        <Text style={styles.errorTitle}>Story not found</Text>
        <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
          <Text style={styles.backButtonText}>Go Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (story.status !== 'complete' || !story.text) {
    const finishing = story.status === 'finishing';
    return (
      <View style={styles.errorContainer}>
        <Text style={styles.errorIcon}>{finishing ? '⏳' : '✏️'}</Text>
        <Text style={styles.errorTitle}>{finishing ? 'Adding the finishing touches…' : "This story isn't finished yet"}</Text>
        {finishing ? (
          <TouchableOpacity style={styles.backButton} onPress={() => { setLoading(true); loadStory(); }}>
            <Text style={styles.backButtonText}>Check again</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity style={styles.backButton} onPress={() => router.replace(`/play/${story.id}`)}>
            <Text style={styles.backButtonText}>Keep going</Text>
          </TouchableOpacity>
        )}
      </View>
    );
  }

  const title = story.title || 'Your Story';
  const hero = story.cast.find((member) => member.role === 'hero');

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <Scenery place="dusk" />
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.headerBackButton}>
          <Text style={styles.headerBackText}>← Back</Text>
        </TouchableOpacity>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView style={styles.content} contentContainerStyle={styles.contentContainer}>
        {hero?.avatarUrl && (
          <View style={styles.avatarSection}>
            <Image source={{ uri: hero.avatarUrl }} style={styles.storyAvatar} />
          </View>
        )}

        {/* Title */}
        <Text style={styles.title}>{title}</Text>

        <TouchableOpacity
          style={[styles.readToMe, readingOn && styles.readToMeOn]}
          onPress={() => setReadToMe(!readingOn)}
          accessibilityRole="button"
          accessibilityState={{ selected: readingOn }}
          testID="story-read-to-me"
        >
          <Icon name="sound" size={24} color={colors.onPrimary} />
          <Text style={styles.readToMeText}>{readingOn ? 'Stop reading' : 'Read to me'}</Text>
        </TouchableOpacity>

        {/* Story Text, a page at a time as the server splits it */}
        <View style={styles.storyTextContainer}>
          {pages.map((page, index) => (
            <Text key={index} style={[styles.paragraph, readingOn && index === reading && styles.paragraphReading]}>
              {page}
            </Text>
          ))}
        </View>

        {/* Books from this story, then a new one (Form + Style chooser). */}
        <View style={styles.actionsContainer}>
          {books.length > 0 && (
            <Text style={styles.booksHeading}>{books.length === 1 ? '1 picture book' : `${books.length} picture books`}</Text>
          )}
          {books.map((book) => (
            <TouchableOpacity key={book.id} style={[styles.storybookButton, { marginBottom: 12 }]} onPress={() => router.push(`/book/${book.id}`)}>
              <View style={styles.storybookThumbnailPlaceholder}>
                <Text style={styles.storybookThumbnailPlaceholderText}>📖</Text>
              </View>
              <View style={styles.storybookButtonContent}>
                <Text style={styles.storybookButtonTitle}>{book.title || title}</Text>
                <Text style={styles.storybookButtonSubtitle}>{bookStatusLabel(book)}</Text>
              </View>
              <Text style={styles.storybookButtonArrow}>›</Text>
            </TouchableOpacity>
          ))}
          <TouchableOpacity style={[styles.actionButton, styles.actionButtonSecondary]} onPress={() => router.push(`/create-book/${story.id}`)}>
            <Text style={styles.actionButtonIcon}>🎨</Text>
            <Text style={styles.actionButtonTextSecondary}>{books.length > 0 ? 'Make another picture book' : 'Make a picture book'}</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  readToMe: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    gap: 10,
    minHeight: 56,
    paddingHorizontal: 24,
    borderRadius: 28,
    backgroundColor: colors.primary,
    borderBottomWidth: 5,
    borderBottomColor: colors.primaryEdge,
    marginBottom: 16,
  },
  readToMeOn: { backgroundColor: colors.sun, borderBottomColor: colors.sunEdge },
  readToMeText: { fontSize: 18, fontFamily: font.heading, color: colors.onPrimary },
  paragraphReading: { backgroundColor: colors.primaryLight, borderRadius: 8 },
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
    fontSize: 20,
    fontWeight: '600', fontFamily: font.bold,
    color: colors.ink,
    marginBottom: 24,
  },
  backButton: {
    backgroundColor: colors.primary,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 8,
  },
  backButtonText: {
    color: colors.onPrimary,
    fontSize: 16,
    fontWeight: '600', fontFamily: font.bold,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.8)',
    borderBottomWidth: 1,
    borderBottomColor: colors.primaryLight,
  },
  headerBackButton: {
    paddingVertical: 8,
    paddingRight: 16,
  },
  headerBackText: {
    fontSize: 16,
    color: colors.primaryText,
    fontWeight: '600', fontFamily: font.bold,
  },
  headerSpacer: {
    flex: 1,
  },
  content: {
    flex: 1,
  },
  contentContainer: {
    padding: 20,
    paddingBottom: 40,
  },
  avatarSection: {
    alignItems: 'center',
    marginBottom: 20,
  },
  storyAvatar: {
    width: 120,
    height: 120,
    borderRadius: 60,
    borderWidth: 4,
    borderColor: '#ffffff',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 8,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold', fontFamily: font.heading,
    color: colors.ink,
    textAlign: 'center',
    marginBottom: 20,
  },
  audioButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ffffff',
    paddingVertical: 14,
    paddingHorizontal: 24,
    borderRadius: 30,
    marginBottom: 24,
    alignSelf: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
    borderWidth: 2,
    borderColor: colors.primary,
  },
  audioButtonPlaying: {
    backgroundColor: colors.primary,
  },
  audioButtonIcon: {
    fontSize: 24,
    marginRight: 8,
  },
  audioButtonText: {
    fontSize: 16,
    fontWeight: '600', fontFamily: font.bold,
    color: colors.primaryText,
  },
  storyTextContainer: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 20,
    marginBottom: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  paragraph: {
    fontSize: 18,
    lineHeight: 28,
    color: colors.ink,
    marginBottom: 16,
  },
  actionsContainer: {
    marginTop: 8,
  },
  booksHeading: {
    fontSize: 16,
    fontWeight: '600', fontFamily: font.bold,
    color: colors.ink,
    marginBottom: 8,
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    paddingHorizontal: 24,
    borderRadius: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  actionButtonPrimary: {
    backgroundColor: colors.success,
  },
  actionButtonSecondary: {
    backgroundColor: '#ffffff',
    borderWidth: 2,
    borderColor: colors.primary,
  },
  actionButtonIcon: {
    fontSize: 24,
    marginRight: 12,
  },
  actionButtonTextPrimary: {
    fontSize: 18,
    fontWeight: '600', fontFamily: font.bold,
    color: colors.onPrimary,
  },
  actionButtonTextSecondary: {
    fontSize: 18,
    fontWeight: '600', fontFamily: font.bold,
    color: colors.primaryText,
  },
  generatingContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    backgroundColor: colors.primaryLight,
    borderRadius: 16,
  },
  generatingText: {
    fontSize: 16,
    color: colors.ink,
    marginLeft: 12,
  },
  storybookButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.leaf,
    borderRadius: 16,
    padding: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  storybookThumbnail: {
    width: 56,
    height: 56,
    borderRadius: 8,
    backgroundColor: '#ffffff',
  },
  storybookThumbnailPlaceholder: {
    width: 56,
    height: 56,
    borderRadius: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.3)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  storybookThumbnailPlaceholderText: {
    fontSize: 24,
  },
  storybookButtonContent: {
    flex: 1,
    marginLeft: 12,
  },
  storybookButtonTitle: {
    fontSize: 16,
    fontWeight: '600', fontFamily: font.bold,
    color: colors.onPrimary,
  },
  storybookButtonSubtitle: {
    fontSize: 13,
    color: colors.ink,
    marginTop: 2,
  },
  storybookButtonArrow: {
    fontSize: 24,
    color: colors.ink,
    marginLeft: 8,
  },
});
