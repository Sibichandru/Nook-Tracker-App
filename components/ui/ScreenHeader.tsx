import { router } from 'expo-router';
import { type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { THEME } from '@/constants/theme';
import { useTheme } from '@/lib/theme';

import { PIcon } from './PIcon';

type ScreenHeaderProps = {
  title?: string;
  /** Takes the title's place, e.g. the search box. */
  children?: ReactNode;
  right?: ReactNode;
};

/** Top bar for pushed screens: 48×48 back button, title, optional right slot. */
export function ScreenHeader({ title, children, right }: ScreenHeaderProps) {
  const { palette } = useTheme();

  return (
    <View style={styles.header}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Back"
        onPress={() => router.back()}
        style={({ pressed }) => [styles.side, pressed && styles.pressed]}
      >
        <PIcon name="back" size={22} color={palette.ink} strokeWidth={2} />
      </Pressable>
      {children ?? (
        <Text
          accessibilityRole="header"
          numberOfLines={1}
          style={[styles.title, { color: palette.ink }]}
        >
          {title}
        </Text>
      )}
      {/* Same width as the back button so a title stays centred. */}
      {right || !children ? <View style={styles.side}>{right}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: THEME.space.xs,
    paddingVertical: THEME.space.xs,
  },
  side: {
    minWidth: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.7,
  },
  title: {
    flex: 1,
    textAlign: 'center',
    fontFamily: THEME.font.display,
    fontSize: THEME.fontSize.title,
    letterSpacing: -0.4,
  },
});
