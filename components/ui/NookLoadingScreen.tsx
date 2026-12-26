/**
 * Full-screen branded loader shown while the app boots.
 *
 * The native splash (expo-splash-screen) uses the same background colour and
 * the same mark, larger and still. Data usually loads before the splash
 * hides, so this is seen only on a slow start.
 */

import Constants from 'expo-constants';
import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { BRAND, NookMarkAnimated, NookWordmark } from '@/components/ui/NookMark';
import { useTheme } from '@/lib/theme';

const TRACK_WIDTH = 160;
const BAR_WIDTH = TRACK_WIDTH / 2;

function ProgressBar({ color, track }: { color: string; track: string }) {
  const reduceMotion = useReducedMotion();
  const x = useSharedValue(reduceMotion ? 0 : -BAR_WIDTH);

  useEffect(() => {
    if (reduceMotion) return;
    x.value = withRepeat(
      withTiming(TRACK_WIDTH, { duration: 1800, easing: Easing.inOut(Easing.cubic) }),
      -1,
      false,
    );
  }, [x, reduceMotion]);

  const barStyle = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel="Loading"
      style={[styles.track, { backgroundColor: track }]}
    >
      <Animated.View style={[styles.bar, { backgroundColor: color }, barStyle]} />
    </View>
  );
}

export function NookLoadingScreen() {
  const { palette, effectiveScheme } = useTheme();
  const brand = effectiveScheme === 'dark' ? BRAND.onDark : BRAND.onLight;
  const muted = { color: palette.inkMuted };

  return (
    <View style={[styles.root, { backgroundColor: palette.bg }]}>
      <Text style={[styles.caption, muted]}>Daily expense & savings</Text>

      <View style={styles.centre}>
        <View
          style={[
            styles.markFrame,
            { backgroundColor: palette.surfaceAlt, borderColor: palette.border },
          ]}
        >
          <NookMarkAnimated size={104} />
        </View>
        <View style={styles.words}>
          <NookWordmark size={32} />
          <Text style={[styles.status, muted]}>{"Tucking away today's numbers…"}</Text>
        </View>
        <ProgressBar color={brand} track={palette.border} />
      </View>

      <Text style={[styles.version, muted]}>
        {`v${Constants.expoConfig?.version ?? ''} · stored on this phone`}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    paddingVertical: 64,
  },
  caption: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 12,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
  },
  centre: { alignItems: 'center', gap: 24 },
  markFrame: {
    width: 144,
    height: 144,
    borderRadius: 32,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  words: { alignItems: 'center', gap: 8 },
  status: { fontFamily: 'Inter_500Medium', fontSize: 14 },
  track: { width: TRACK_WIDTH, height: 6, borderRadius: 3, overflow: 'hidden' },
  bar: { width: BAR_WIDTH, height: 6, borderRadius: 3 },
  version: { fontFamily: 'Inter_400Regular', fontSize: 12 },
});
