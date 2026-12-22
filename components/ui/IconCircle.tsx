import { StyleSheet, View } from 'react-native';

import { ON_FILL, withAlpha } from '@/constants/theme';

import { PIcon, type PIconName } from './PIcon';

type IconCircleProps = {
  name: PIconName;
  color: string;
  /** Outer circle size in pt (default 34) */
  size?: number;
  /** Inner icon size in pt (default ~ size * 0.53) */
  iconSize?: number;
  /**
   * When true, the bg uses the full color with no alpha (for selected states).
   * Pass an accent `fill` here, not `base`, so the white icon stays readable.
   */
  solid?: boolean;
};

export function IconCircle({
  name,
  color,
  size = 34,
  iconSize,
  solid = false,
}: IconCircleProps) {
  const computedIconSize = iconSize ?? Math.round(size * 0.53);
  const backgroundColor = solid ? color : withAlpha(color, 0.13);

  return (
    <View
      style={[
        styles.base,
        {
          width: size,
          height: size,
          borderRadius: Math.round(size * 0.3),
          backgroundColor,
        },
      ]}
    >
      <PIcon
        name={name}
        size={computedIconSize}
        color={solid ? ON_FILL : color}
        strokeWidth={2}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
