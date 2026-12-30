import { Scenery } from '../src/components/scenery';
import { useCallback, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Image, ScrollView } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useChild } from '../src/contexts/ChildContext';
import { useApiClient, type LibraryCounts } from '../src/contexts/ApiClientContext';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image as Artwork } from 'expo-image';
import { Icon } from '../src/components/brand';
import { PinPrompt } from '../src/components/pin-prompt';
import { colors, font } from '../src/theme';

export default function HomeScreen() {
  const router = useRouter();
  const { childProfile, clearChild } = useChild();
  const apiClient = useApiClient();
  const [counts, setCounts] = useState<LibraryCounts | null>(null);
  const [askingPin, setAskingPin] = useState(false);

  // How many stories and books this child has (server counts), refreshed on return.
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      apiClient
        .librarySummary()
        .then((summary) => {
          if (!cancelled) setCounts((childProfile?.id && summary.byChild[childProfile.id]) || { stories: 0, books: 0, hidden: 0 });
        })
        .catch(() => undefined); // the cards still work without counts
      return () => {
        cancelled = true;
      };
    }, [apiClient, childProfile?.id])
  );

  // Switching child needs the parent PIN (Andrew's decision, the same rule as the web app).
  const handleSwitchChild = async () => {
    setAskingPin(false);
    await clearChild();
    router.replace('/select-child');
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <Scenery />
      <PinPrompt
        visible={askingPin}
        reason="to switch child"
        onUnlocked={handleSwitchChild}
        onCancel={() => setAskingPin(false)}
      />
      <ScrollView contentContainerStyle={styles.content}>
        <TouchableOpacity style={styles.switcher} testID="switch-child" accessibilityRole="button" onPress={() => setAskingPin(true)}>
          <Icon name="child" size={20} color={colors.primaryText} />
          <Text style={styles.label}>Switch child</Text>
        </TouchableOpacity>
        <Text style={styles.greeting}>Hi, {childProfile?.displayName || 'Friend'}!</Text>
        <View style={styles.hero}>
          {childProfile?.likeness?.avatar ? (
            <Image source={{ uri: childProfile.likeness.avatar }} style={styles.avatar} />
          ) : (
            <View style={styles.avatar}><Text style={styles.initial}>{childProfile?.displayName?.charAt(0) || '?'}</Text></View>
          )}
          <Artwork source={require('../assets/story/pages.svg')} contentFit="contain" style={styles.pages} />
        </View>
        <TouchableOpacity style={styles.create} accessibilityRole="button" onPress={() => router.push('/create')}>
          <Icon name="create" size={24} color={colors.ink} />
          <Text style={styles.action}>Make a new story</Text>
        </TouchableOpacity>
        <View style={styles.library}>
          <TouchableOpacity style={styles.link} onPress={() => router.push({pathname: '/create', params: {friends: '1'}})}>
            <Text style={styles.label}>My friends</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.link} onPress={() => router.push('/books')}>
            <Text style={styles.label}>My books{counts ? ' (' + counts.books + ')' : ''}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.link} onPress={() => router.push('/stories')}>
            <Text style={styles.label}>My stories{counts ? ' (' + counts.stories + ')' : ''}</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: 20, padding: 18, paddingTop: 84, paddingBottom: 64 },
  switcher: { position: 'absolute', top: 12, right: 16, backgroundColor: colors.paper, borderRadius: 26, flexDirection: 'row', gap: 8, alignItems: 'center', paddingHorizontal: 16, minHeight: 48 },
  greeting: { fontFamily: font.heading, fontSize: 30, color: colors.ink, textAlign: 'center', paddingHorizontal: 18, borderRadius: 28, backgroundColor: colors.paper },
  hero: { width: '100%', alignItems: 'center' },
  avatar: { width: 146, height: 146, borderRadius: 73, borderWidth: 4, borderColor: colors.paper, backgroundColor: colors.sun, justifyContent: 'center', alignItems: 'center' },
  initial: { fontFamily: font.heading, fontSize: 44, color: colors.ink },
  pages: { marginTop: -36, width: '100%', maxWidth: 290, aspectRatio: 500 / 148 },
  create: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 14, paddingHorizontal: 22, borderRadius: 40, backgroundColor: colors.primary, borderBottomWidth: 4, borderColor: colors.primaryEdge, elevation: 4 },
  action: { flexShrink: 1, fontFamily: font.heading, textAlign: 'center', fontSize: 22, color: colors.ink },
  library: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 10 },
  link: { paddingHorizontal: 14, minHeight: 52, justifyContent: 'center', borderRadius: 28, backgroundColor: colors.paper, borderBottomWidth: 3, borderColor: colors.border, elevation: 2 },
  label: { fontFamily: font.bold, fontSize: 17, color: colors.ink },
});
