import { useState, useEffect, useCallback } from 'react';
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
import { useChild } from '../../src/contexts/ChildContext';
import { AskGrownUp } from '../../src/components/ask-grown-up';
import {
  useApiClient,
  ApiError,
  newIdempotencyKey,
  kidSafeMessage,
  API_BASE_URL,
  type FormOption,
  type BookStyleChoice,
} from '../../src/contexts/ApiClientContext';
import { useAuth } from '../../src/contexts/AuthContext';

/**
 * Turn a finished Story into a picture book (ADR-0011): the child picks a Form
 * (what kind of book) then a Style (how it looks). Choosing a Style creates the
 * Book with POST /api/books — length and density default from the Form on the
 * server — and opens the Book view, which watches it being made.
 */
export default function CreateBookScreen() {
  const router = useRouter();
  const { storyId } = useLocalSearchParams<{ storyId: string }>();
  const apiClient = useApiClient();
  const { childId } = useChild();
  const { getToken } = useAuth();

  const [forms, setForms] = useState<FormOption[]>([]);
  const [styles_, setStyles] = useState<BookStyleChoice[]>([]);
  const [familyCount, setFamilyCount] = useState(0);
  // Family Style samples are served only with the caller's token.
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [form, setForm] = useState<FormOption | null>(null);
  const [chosenStyleId, setChosenStyleId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  // The plan has no books left (402 ENTITLEMENT_LIMIT): the child can ask a grown-up instead.
  const [outOfBooks, setOutOfBooks] = useState(false);

  const loadCatalog = useCallback(async () => {
    setLoadError(null);
    setLoading(true);
    try {
      const [formList, styleList, idToken] = await Promise.all([apiClient.catalog.outputTypes(), apiClient.catalog.bookStyles(childId), getToken()]);
      setForms(formList);
      setStyles(styleList.styles);
      setFamilyCount(styleList.familyCount);
      setToken(idToken ?? null);
    } catch (e) {
      console.error('Error loading book choices:', e);
      setLoadError("We couldn't load the book choices.");
    } finally {
      setLoading(false);
    }
  }, [apiClient, childId, getToken]);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  const familyStyles = styles_.slice(0, familyCount);
  const curatedStyles = styles_.slice(familyCount);

  const chooseStyle = async (style: BookStyleChoice) => {
    if (!form || !storyId || creating) return;
    setChosenStyleId(style.id);
    setCreating(true);
    setCreateError(null);
    try {
      const result = await apiClient.books.create({
        storyId,
        formId: form.id,
        styleId: style.id,
        idempotencyKey: newIdempotencyKey(),
      });
      router.replace(`/book/${result.bookId}`);
    } catch (e) {
      console.error('Error creating book:', e);
      if (e instanceof ApiError && e.code === 'ENTITLEMENT_LIMIT') setOutOfBooks(true);
      else setCreateError(kidSafeMessage(e));
      setChosenStyleId(null);
      setCreating(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#7c6ae0" />
        <Text style={styles.loadingText}>Loading book choices...</Text>
      </View>
    );
  }

  if (loadError) {
    return (
      <View style={styles.errorContainer}>
        <Text style={styles.errorIcon}>📚</Text>
        <Text style={styles.errorTitle}>{loadError}</Text>
        <TouchableOpacity style={styles.primaryButton} onPress={loadCatalog}>
          <Text style={styles.primaryButtonText}>Try Again</Text>
        </TouchableOpacity>
      </View>
    );
  }

  // Step 1: choose the Form.
  if (!form) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
            <Text style={styles.backText}>← Back</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Step 1 of 2</Text>
          <View style={styles.headerSpacer} />
        </View>
        <ScrollView style={styles.content} contentContainerStyle={styles.contentContainer}>
          <Text style={styles.bigIcon}>📘</Text>
          <Text style={styles.title}>Choose Your Book Type</Text>
          <Text style={styles.subtitle}>How would you like your story to look?</Text>
          {forms.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyText}>No book types available right now.</Text>
            </View>
          ) : (
            forms.map((option) => (
              <TouchableOpacity key={option.id} style={styles.formCard} onPress={() => setForm(option)}>
                <Text style={styles.formTitle}>{option.childFacingLabel || option.name}</Text>
                {option.shortDescription ? <Text style={styles.formDescription}>{option.shortDescription}</Text> : null}
              </TouchableOpacity>
            ))
          )}
        </ScrollView>
      </SafeAreaView>
    );
  }

  const renderStyle = (style: BookStyleChoice) => {
    const chosen = chosenStyleId === style.id;
    return (
      <TouchableOpacity
        key={style.id}
        style={[styles.styleItem, creating && !chosen && styles.dimmed]}
        onPress={() => chooseStyle(style)}
        disabled={creating}
      >
        <View style={[styles.styleThumb, chosen && styles.styleThumbChosen]}>
          {style.sampleImageUrl && (!style.samplePrivate || token) ? (
            <Image
              source={
                style.samplePrivate
                  ? { uri: `${API_BASE_URL}${style.sampleImageUrl}`, headers: { Authorization: `Bearer ${token}` } }
                  : { uri: style.sampleImageUrl }
              }
              style={styles.styleImage}
            />
          ) : (
            <View style={styles.styleImagePlaceholder}>
              <Text style={styles.styleImagePlaceholderIcon}>🎨</Text>
            </View>
          )}
          {chosen ? (
            <View style={styles.styleOverlay}>
              {creating ? <ActivityIndicator color="#ffffff" /> : <Text style={styles.styleCheck}>✓</Text>}
            </View>
          ) : null}
        </View>
        <Text style={styles.styleTitle}>{style.title}</Text>
      </TouchableOpacity>
    );
  };

  // Step 2: choose the Style (tapping one creates the Book).
  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => !creating && setForm(null)} style={styles.backButton} disabled={creating}>
          <Text style={[styles.backText, creating && styles.disabledText]}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Step 2 of 2</Text>
        <View style={styles.headerSpacer} />
      </View>
      <ScrollView style={styles.content} contentContainerStyle={styles.contentContainer}>
        <Text style={styles.bigIcon}>🎨</Text>
        <Text style={styles.title}>Pick Your Art Style</Text>
        <Text style={styles.subtitle}>Tap the picture you like best!</Text>
        {createError ? <Text style={styles.createError}>{createError}</Text> : null}
        {outOfBooks && childId ? <AskGrownUp childId={childId} kind="books" /> : null}
        {familyStyles.length > 0 ? (
          <>
            <Text style={styles.groupTitle}>Made by your family</Text>
            <View style={styles.styleGrid}>{familyStyles.map(renderStyle)}</View>
            {curatedStyles.length > 0 ? <Text style={styles.groupTitle}>More art styles</Text> : null}
          </>
        ) : null}
        <View style={styles.styleGrid}>{curatedStyles.map(renderStyle)}</View>
        {styles_.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>No art styles available right now.</Text>
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f4f1fb' },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#f4f1fb' },
  loadingText: { marginTop: 16, fontSize: 16, color: '#5b4ba0' },
  errorContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#f4f1fb', padding: 40 },
  errorIcon: { fontSize: 64, marginBottom: 16 },
  errorTitle: { fontSize: 18, fontWeight: '600', fontFamily: 'PTSans_700Bold', color: '#374151', marginBottom: 24, textAlign: 'center' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.8)',
    borderBottomWidth: 1,
    borderBottomColor: '#ede7fb',
  },
  backButton: { paddingVertical: 8, paddingRight: 16 },
  backText: { fontSize: 16, color: '#7c6ae0', fontWeight: '600', fontFamily: 'PTSans_700Bold' },
  disabledText: { color: '#d1d5db' },
  headerTitle: { flex: 1, textAlign: 'center', fontSize: 16, fontWeight: '600', fontFamily: 'PTSans_700Bold', color: '#4b3b86' },
  headerSpacer: { width: 60 },
  content: { flex: 1 },
  contentContainer: { padding: 20, paddingBottom: 40 },
  bigIcon: { fontSize: 48, textAlign: 'center', marginBottom: 8 },
  title: { fontSize: 24, fontWeight: 'bold', fontFamily: 'PTSans_700Bold', color: '#4b3b86', textAlign: 'center', marginBottom: 4 },
  subtitle: { fontSize: 16, color: '#5b4ba0', textAlign: 'center', marginBottom: 20 },
  formCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    borderWidth: 2,
    borderColor: '#ede7fb',
    padding: 18,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 2,
  },
  formTitle: { fontSize: 18, fontWeight: 'bold', fontFamily: 'PTSans_700Bold', color: '#1f2937' },
  formDescription: { fontSize: 14, color: '#6b7280', marginTop: 4 },
  groupTitle: { fontSize: 18, fontWeight: '700', fontFamily: 'PTSans_700Bold', color: '#3b2f7a', textAlign: 'center', marginTop: 8, marginBottom: 8 },
  styleGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  styleItem: { width: '47%', alignItems: 'center', marginBottom: 20 },
  dimmed: { opacity: 0.5 },
  styleThumb: {
    width: 120,
    height: 120,
    borderRadius: 60,
    overflow: 'hidden',
    borderWidth: 4,
    borderColor: '#ede7fb',
    backgroundColor: '#ffffff',
  },
  styleThumbChosen: { borderColor: '#7c6ae0' },
  styleImage: { width: '100%', height: '100%' },
  styleImagePlaceholder: { width: '100%', height: '100%', justifyContent: 'center', alignItems: 'center', backgroundColor: '#f4f1fb' },
  styleImagePlaceholderIcon: { fontSize: 36 },
  styleOverlay: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(245, 158, 11, 0.4)', justifyContent: 'center', alignItems: 'center' },
  styleCheck: { fontSize: 44, color: '#ffffff', fontWeight: 'bold', fontFamily: 'PTSans_700Bold' },
  styleTitle: { fontSize: 15, fontWeight: '600', fontFamily: 'PTSans_700Bold', color: '#1f2937', textAlign: 'center', marginTop: 8 },
  createError: { fontSize: 15, color: '#5b4ba0', textAlign: 'center', marginBottom: 16 },
  emptyCard: { backgroundColor: '#ffffff', borderRadius: 16, padding: 24, alignItems: 'center', marginTop: 12 },
  emptyText: { fontSize: 15, color: '#6b7280' },
  primaryButton: { backgroundColor: '#7c6ae0', paddingHorizontal: 24, paddingVertical: 12, borderRadius: 8 },
  primaryButtonText: { color: '#ffffff', fontSize: 16, fontWeight: '600', fontFamily: 'PTSans_700Bold' },
});
