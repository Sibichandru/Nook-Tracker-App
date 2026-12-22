import { type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { THEME } from '@/constants/theme';
import { useTheme } from '@/lib/theme';

import { PIcon } from './PIcon';

/** Every bottom sheet caps its height at this fraction of the window. */
export const SHEET_MAX_HEIGHT_RATIO = 0.92;

type SheetHeaderProps = {
  title: string;
  /** Shows a 48×48 close button before the title. */
  onClose?: () => void;
  /** 'back' swaps the ✕ for a back arrow (later steps of a multi-step sheet). */
  closeIcon?: 'close' | 'back';
  right?: ReactNode;
};

export function SheetHeader({
  title,
  onClose,
  closeIcon = 'close',
  right,
}: SheetHeaderProps) {
  const { palette } = useTheme();

  return (
    <View style={[styles.row, onClose || right ? styles.tall : null]}>
      {onClose ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={closeIcon === 'back' ? 'Back' : 'Close'}
          onPress={onClose}
          style={({ pressed }) => [styles.close, pressed && styles.pressed]}
        >
          <PIcon name={closeIcon} size={20} color={palette.ink} strokeWidth={2} />
        </Pressable>
      ) : null}
      <Text
        accessibilityRole="header"
        numberOfLines={1}
        style={[styles.title, { color: palette.ink }]}
      >
        {title}
      </Text>
      {right}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: THEME.space.xs,
    paddingHorizontal: THEME.space.xs,
  },
  // Only when there is a control to tap; a title-only header stays short.
  tall: {
    minHeight: 48,
  },
  close: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.7,
  },
  title: {
    flex: 1,
    fontFamily: THEME.font.display,
    fontSize: THEME.fontSize.title,
    letterSpacing: -0.4,
  },
});
