import { Scenery } from '../src/components/scenery';
import { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  FlatList,
  Image,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { PinPrompt } from '../src/components/pin-prompt';
import { useRouter } from 'expo-router';
import { useAuth } from '../src/contexts/AuthContext';
import { useChild } from '../src/contexts/ChildContext';
import { colors, font } from '../src/theme';

export default function SelectChildScreen() {
  const router = useRouter();
  const { signOut } = useAuth();
  const { children, loading, setChild, childId } = useChild();
  const [selecting, setSelecting] = useState<string | null>(null);
  const [askingPin, setAskingPin] = useState(false);

  const handleSelectChild = async (selectedChildId: string) => {
    setSelecting(selectedChildId);
    try {
      await setChild(selectedChildId);
      router.replace('/home');
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Failed to select child');
    } finally {
      setSelecting(null);
    }
  };

  // Signing out needs the parent PIN, as on the web: a child holding the phone must not be able to.
  const handleSignOut = async () => {
    setAskingPin(false);
    await signOut();
    router.replace('/login');
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={colors.primaryText} />
        <Text style={styles.loadingText}>Loading your children...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Scenery />
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.title}>Who’s reading?</Text>
        <Text style={styles.subtitle}>Select a child to continue</Text>
      </View>

      {/* Children Grid */}
      {children.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyIcon}>👶</Text>
          <Text style={styles.emptyText}>No children found</Text>
          <Text style={styles.emptySubtext}>
            Please add children in the parent app first.
          </Text>
        </View>
      ) : (
        <FlatList
          data={children}
          numColumns={2}
          contentContainerStyle={styles.grid}
          columnWrapperStyle={styles.gridRow}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <TouchableOpacity
              style={[
                styles.childCard,
                childId === item.id && styles.childCardSelected,
              ]}
              onPress={() => handleSelectChild(item.id)}
              disabled={selecting !== null}
            >
              {selecting === item.id ? (
                <View style={styles.avatarPlaceholder}>
                  <ActivityIndicator color={colors.primaryText} />
                </View>
              ) : item.likeness?.avatar ? (
                <Image
                  source={{ uri: item.likeness.avatar }}
                  style={styles.avatar}
                />
              ) : (
                <View style={styles.avatarPlaceholder}>
                  <Text style={styles.avatarInitial}>
                    {item.displayName?.charAt(0)?.toUpperCase() || '?'}
                  </Text>
                </View>
              )}
              <Text style={styles.childName} numberOfLines={1}>
                {item.displayName}
              </Text>
            </TouchableOpacity>
          )}
        />
      )}

      {/* Sign Out Button */}
      <PinPrompt visible={askingPin} reason="to sign out" onUnlocked={handleSignOut} onCancel={() => setAskingPin(false)} />
      <TouchableOpacity style={styles.signOutButton} onPress={() => setAskingPin(true)} testID="sign-out">
        <Text style={styles.signOutText}>Sign Out</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
    paddingTop: 60,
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
    paddingHorizontal: 24,
    marginBottom: 24,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold', fontFamily: font.heading,
    color: colors.ink,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 16,
    color: colors.primaryText,
    textAlign: 'center',
    marginTop: 8,
  },
  grid: {
    paddingHorizontal: 16,
    paddingBottom: 24,
  },
  gridRow: {
    justifyContent: 'space-evenly',
  },
  childCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 16,
    alignItems: 'center',
    width: '45%',
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
    borderWidth: 3,
    borderColor: 'transparent',
  },
  childCardSelected: {
    borderColor: colors.primary,
  },
  avatar: {
    width: 80,
    height: 80,
    borderRadius: 40,
    marginBottom: 12,
  },
  avatarPlaceholder: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: colors.primaryLight,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  avatarInitial: {
    fontSize: 32,
    fontWeight: 'bold', fontFamily: font.bold,
    color: colors.ink,
  },
  childName: {
    fontSize: 16,
    fontWeight: '600', fontFamily: font.bold,
    color: colors.ink,
    textAlign: 'center',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 40,
  },
  emptyIcon: {
    fontSize: 64,
    marginBottom: 16,
  },
  emptyText: {
    fontSize: 20,
    fontWeight: '600', fontFamily: font.bold,
    color: colors.ink,
    marginBottom: 8,
  },
  emptySubtext: {
    fontSize: 16,
    color: colors.inkSoft,
    textAlign: 'center',
  },
  signOutButton: {
    paddingVertical: 16,
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: colors.primaryLight,
  },
  signOutText: {
    fontSize: 16,
    color: colors.danger,
  },
});
