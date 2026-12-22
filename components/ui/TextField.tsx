import { BottomSheetTextInput } from '@gorhom/bottom-sheet';
import { StyleSheet, Text, type TextInputProps, View } from 'react-native';

import { THEME } from '@/constants/theme';
import { useTheme } from '@/lib/theme';

type TextFieldProps = TextInputProps & {
  /** Sentence case; shown in small caps above the input. */
  label: string;
  /** Large display-font value, for money amounts. */
  amount?: boolean;
};

/**
 * Label + input. Uses BottomSheetTextInput, so it must sit inside a bottom
 * sheet (every text field in the app does today).
 */
export function TextField({ label, amount, style, ...input }: TextFieldProps) {
  const { palette } = useTheme();

  return (
    <View style={styles.field}>
      {/* The input carries the label for screen readers; don't read it twice. */}
      <Text
        importantForAccessibility="no"
        style={[styles.label, { color: palette.inkMuted }]}
      >
        {label}
      </Text>
      <BottomSheetTextInput
        accessibilityLabel={label}
        placeholderTextColor={palette.inkSoft}
        {...input}
        style={[
          styles.input,
          {
            backgroundColor: palette.surfaceAlt,
            borderColor: palette.border,
            color: palette.ink,
          },
          amount && styles.amount,
          style,
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    gap: 6,
  },
  label: {
    fontFamily: THEME.font.semibold,
    fontSize: THEME.fontSize.xs,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    paddingHorizontal: THEME.space.xs,
  },
  input: {
    borderWidth: 1,
    borderRadius: THEME.radius.md,
    paddingHorizontal: 14,
    paddingVertical: THEME.space.md,
    fontFamily: THEME.font.medium,
    fontSize: 14,
  },
  amount: {
    fontFamily: THEME.font.display,
    fontSize: 24,
  },
});
