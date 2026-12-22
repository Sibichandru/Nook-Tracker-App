import { Pressable, StyleSheet, Text, View } from 'react-native';

import { type Accent, type Palette, useTheme } from '@/lib/theme';

import { PIcon, type PIconName } from './PIcon';

type ChipProps = {
  label: string;
  icon?: PIconName;
  iconColor?: string;
  active?: boolean;
  onPress?: () => void;
  accessibilityLabel?: string;
};

export function Chip({
  label,
  icon,
  iconColor,
  active = false,
  onPress,
  accessibilityLabel,
}: ChipProps) {
  const { palette, accent } = useTheme();
  const styles = makeStyles(palette, accent, active);

  const content = (
    <>
      {icon ? (
        <PIcon
          name={icon}
          size={14}
          color={iconColor ?? styles.text.color}
          strokeWidth={2}
        />
      ) : null}
      <Text style={styles.text}>{label}</Text>
    </>
  );

  if (!onPress) {
    return <View style={styles.chip}>{content}</View>;
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ selected: active }}
      onPress={onPress}
      // 36dp chip + 6dp slop above and below = 48dp touch area.
      hitSlop={{ top: 6, bottom: 6 }}
      style={({ pressed }) => [styles.chip, pressed && styles.pressed]}
    >
      {content}
    </Pressable>
  );
}

function makeStyles(palette: Palette, accent: Accent, active: boolean) {
  return StyleSheet.create({
    chip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      minHeight: 36,
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: 999,
      backgroundColor: active ? accent.fill : palette.chipBg,
      borderWidth: 1,
      borderColor: active ? accent.fill : palette.border,
    },
    pressed: {
      opacity: 0.7,
    },
    text: {
      fontFamily: 'Inter_500Medium',
      fontSize: 13,
      color: active ? accent.onFill : palette.ink,
    },
  });
}
