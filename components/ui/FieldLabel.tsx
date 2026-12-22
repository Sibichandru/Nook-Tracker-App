import { StyleSheet, Text, type TextProps } from 'react-native';

import { THEME } from '@/constants/theme';
import { useTheme } from '@/lib/theme';

/**
 * The label TextField draws above its input, for fields that are not a text
 * input (segmented controls, pickers, swatch grids). Pass sentence case.
 */
export function FieldLabel({ style, ...props }: TextProps) {
  const { palette } = useTheme();
  return <Text {...props} style={[styles.label, { color: palette.inkMuted }, style]} />;
}

// Same values as TextField's label.
const styles = StyleSheet.create({
  label: {
    fontFamily: THEME.font.semibold,
    fontSize: THEME.fontSize.xs,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    paddingHorizontal: THEME.space.xs,
  },
});
