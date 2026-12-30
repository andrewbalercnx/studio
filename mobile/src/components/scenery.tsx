import { useCallback, useRef } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { useFocusEffect } from 'expo-router';
import { colors } from '../theme';

const places = {
  forest: require('../../assets/story/forest.webp'),
  castle: require('../../assets/story/castle.webp'),
  moon: require('../../assets/story/moon.webp'),
  cave: require('../../assets/story/cave.webp'),
  dusk: require('../../assets/story/dusk.webp'),
};

// Both painted layers ship in the APK. Only the decorative planes move.
export function Scenery({ place = 'forest' }: { place?: keyof typeof places }) {
  const progress = useRef(new Animated.Value(0)).current;
  useFocusEffect(useCallback(() => {
    let live = true;
    const glide = (toValue: number, duration: number) =>
      Animated.timing(progress, { toValue, duration, easing: Easing.inOut(Easing.sin), useNativeDriver: true });
    const drift = Animated.loop(Animated.sequence([glide(1, 8000), glide(-1, 16000), glide(0, 8000)]));
    function motion(reduced: boolean) {
      if (!live) return;
      drift.stop();
      drift.reset();
      progress.setValue(0);
      if (!reduced) drift.start();
    }
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', motion);
    AccessibilityInfo.isReduceMotionEnabled().then(motion).catch(() => motion(true));
    return () => { live = false; drift.stop(); sub.remove(); };
  }, [progress]));
  return (
    <View pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants" style={styles.scene}>
      <Animated.View style={[styles.sky, { transform: [{ translateX: Animated.multiply(progress, 7) }] }]}>
        <Image source={places[place]} style={StyleSheet.absoluteFill} contentFit="cover" />
      </Animated.View>
      <View style={styles.wash} />
      <Animated.View style={[styles.leaves, { transform: [{ translateX: Animated.multiply(progress, -16) }] }]}>
        <Image source={require('../../assets/story/ferns.webp')} style={StyleSheet.absoluteFill} contentFit="fill" />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  scene: { ...StyleSheet.absoluteFillObject, backgroundColor: colors.background, overflow: 'hidden' },
  sky: { position: 'absolute', top: 0, bottom: 0, left: -12, right: -12, opacity: 0.52 },
  wash: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(255,249,237,0.42)' },
  leaves: { position: 'absolute', bottom: 0, left: -22, right: -22, height: '31%', opacity: 0.68 },
});
