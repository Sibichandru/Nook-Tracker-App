import { StyleSheet, Text } from 'react-native';

import { THEME } from '@/constants/theme';
import { useTheme } from '@/lib/theme';

/** Small uppercase label above a group of rows. Pass sentence case. */
export function SectionTitle({ children }: { children: string }) {
  const { palette } = useTheme();
  return (
    <Text
      accessibilityRole="header"
      style={[styles.title, { color: palette.inkMuted }]}
    >
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({
  title: {
    fontFamily: THEME.font.semibold,
    fontSize: THEME.fontSize.sm,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
    paddingHorizontal: THEME.space.xs,
  },
});
