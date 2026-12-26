/**
 * The Tuckaway brand mark and wordmark.
 *
 * A folded-wing "t": a mint stem that curves into a cradle, an emerald wing
 * folded over it, and a gold coin tucked inside the curve. The colours are the
 * brand's own and do not follow the user's accent.
 *
 * The same shapes appear in `assets/brand/*.svg`, which `npm run icons` renders
 * into the launcher and splash PNGs. If you change the shape here, change it
 * there too — one is compiled into the app binary, the other draws at runtime.
 * (File and component names keep the app's old working name, "Nook".)
 */

import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { useTheme } from '@/lib/theme';

export const BRAND = {
  tile: '#00513D',
  rim: '#9AE9CA',
  stem: '#9AE9CA',
  wing: '#197A5F',
  coin: '#E5A93B',
  coinShine: 'rgba(251, 225, 156, 0.75)',
  /** Wordmark and loader colour on light and dark backgrounds. */
  onLight: '#00513D',
  onDark: '#88D6B8',
};

/** Shapes in a 100×100 tile. */
const TILE_RADIUS = 28;
const STEM =
  'M36 15C36 12.79 37.79 11 40 11H45C47.21 11 49 12.79 49 15V56C49 63.73 55.27 70 63 70H71C73.21 70 75 71.79 75 74V77C75 79.21 73.21 81 71 81H61C47.19 81 36 69.81 36 56V15Z';
const WING =
  'M19 31C19 28.79 20.79 27 23 27H60C69.94 27 78 35.06 78 45V46C78 48.21 76.21 50 74 50H69C66.79 50 65 48.21 65 46V45C65 41.69 62.31 39 59 39H23C20.79 39 19 37.21 19 35V31Z';
/**
 * Centre of the wing, as a share of the tile: the point it flexes around. An
 * array, because React Native's string form drops decimals.
 */
const WING_ORIGIN = ['48.5%', '38.5%', 0];
const COIN = { cx: 65, cy: 57, r: 10.5 };
const SHINE = { cx: 62, cy: 54, r: 2.6 };

function Tile({ size, children }: { size: number; children?: React.ReactNode }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Rect width="100" height="100" rx={TILE_RADIUS} fill={BRAND.tile} />
      <Rect
        x="1"
        y="1"
        width="98"
        height="98"
        rx={TILE_RADIUS - 1}
        stroke={BRAND.rim}
        strokeOpacity={0.18}
        strokeWidth={1.5}
        fill="none"
      />
      <Path d={STEM} fill={BRAND.stem} />
      {children}
    </Svg>
  );
}

export function NookMark({ size = 64 }: { size?: number }) {
  return (
    <Tile size={size}>
      <Path d={WING} fill={BRAND.wing} />
      <Circle {...COIN} fill={BRAND.coin} />
      <Circle {...SHINE} fill={BRAND.coinShine} />
    </Tile>
  );
}

/* ---------------------------------------------------------------------- *
 * Animated mark — the coin drops into the cradle and the wing hugs it.
 *
 * The moving parts are Views laid over the SVG rather than animated SVG
 * attributes, which are unreliable on the New Architecture.
 * ---------------------------------------------------------------------- */

const LOOP_MS = 2400;

export function NookMarkAnimated({ size = 88 }: { size?: number }) {
  const reduceMotion = useReducedMotion();
  const progress = useSharedValue(0);

  useEffect(() => {
    if (reduceMotion) return;
    progress.value = withRepeat(
      withTiming(1, { duration: LOOP_MS, easing: Easing.linear }),
      -1,
      false,
    );
  }, [progress, reduceMotion]);

  const u = size / 100;

  const wingStyle = useAnimatedStyle(() => {
    const hug = interpolate(progress.value, [0, 0.35, 0.55, 0.72, 1], [0, 0, 1, 0, 0]);
    return {
      transform: [
        { scaleX: 1 + 0.04 * hug },
        { scaleY: 1 - 0.04 * hug },
        { rotate: `${-2 * hug}deg` },
      ],
    };
  });
  const coinStyle = useAnimatedStyle(() => {
    const p = progress.value;
    const slide = interpolate(p, [0, 0.22, 0.55, 1], [18, 10, 0, 0]) * u;
    return {
      opacity: interpolate(p, [0, 0.22, 0.85, 1], [0, 1, 1, 0]),
      transform: [
        { translateX: slide },
        { translateY: -slide },
        { scale: interpolate(p, [0, 0.22, 0.85, 1], [0.75, 1, 1, 0.85]) },
      ],
    };
  });

  // The loop starts and ends with the coin hidden, so without motion show the
  // finished mark instead.
  if (reduceMotion) return <NookMark size={size} />;

  return (
    <View style={{ width: size, height: size }}>
      <Tile size={size} />
      <Animated.View
        style={[StyleSheet.absoluteFill, { transformOrigin: WING_ORIGIN }, wingStyle]}
      >
        <Svg width={size} height={size} viewBox="0 0 100 100">
          <Path d={WING} fill={BRAND.wing} />
        </Svg>
      </Animated.View>
      <Animated.View
        style={[
          {
            position: 'absolute',
            left: (COIN.cx - COIN.r) * u,
            top: (COIN.cy - COIN.r) * u,
            width: COIN.r * 2 * u,
            height: COIN.r * 2 * u,
            borderRadius: COIN.r * u,
            backgroundColor: BRAND.coin,
          },
          coinStyle,
        ]}
      >
        <View
          style={{
            position: 'absolute',
            left: (SHINE.cx - SHINE.r - (COIN.cx - COIN.r)) * u,
            top: (SHINE.cy - SHINE.r - (COIN.cy - COIN.r)) * u,
            width: SHINE.r * 2 * u,
            height: SHINE.r * 2 * u,
            borderRadius: SHINE.r * u,
            backgroundColor: BRAND.coinShine,
          }}
        />
      </Animated.View>
    </View>
  );
}

/**
 * "tuckaway", lower case, set in DM Serif Display. Live text rather than part
 * of the SVG, because the icon generator has no access to the font.
 */
export function NookWordmark({ size = 40 }: { size?: number }) {
  const { effectiveScheme } = useTheme();
  return (
    <Text
      accessibilityLabel="Tuckaway"
      style={{
        fontFamily: 'DMSerifDisplay_400Regular',
        fontSize: size,
        lineHeight: size * 1.1,
        // The serif reads loose at display sizes; the design tightens it.
        letterSpacing: size * -0.022,
        color: effectiveScheme === 'dark' ? BRAND.onDark : BRAND.onLight,
      }}
    >
      tuckaway
    </Text>
  );
}
