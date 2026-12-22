import { StyleSheet, Text, View } from 'react-native';

import { THEME } from '@/constants/theme';
import { useTheme } from '@/lib/theme';

import { Button } from './Button';
import { PIcon, type PIconName } from './PIcon';

type EmptyStateProps = {
  icon: PIconName;
  title: string;
  hint?: string;
  action?: { label: string; onPress: () => void };
};

export function EmptyState({ icon, title, hint, action }: EmptyStateProps) {
  const { palette } = useTheme();

  return (
    <View style={styles.wrap}>
      <View style={[styles.iconCircle, { backgroundColor: palette.surfaceAlt }]}>
        <PIcon name={icon} size={28} color={palette.inkSoft} strokeWidth={2} />
      </View>
      <Text style={[styles.title, { color: palette.ink }]}>{title}</Text>
      {hint ? (
        <Text style={[styles.hint, { color: palette.inkMuted }]}>{hint}</Text>
      ) : null}
      {action ? (
        <View style={styles.action}>
          <Button
            label={action.label}
            variant="secondary"
            onPress={action.onPress}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    gap: THEME.space.sm,
    paddingVertical: 40,
  },
  iconCircle: {
    width: 64,
    height: 64,
    borderRadius: THEME.radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: THEME.space.xs,
  },
  title: {
    fontFamily: THEME.font.semibold,
    fontSize: THEME.fontSize.lg,
    textAlign: 'center',
  },
  hint: {
    fontFamily: THEME.font.body,
    fontSize: THEME.fontSize.md,
    textAlign: 'center',
    paddingHorizontal: 32,
  },
  action: {
    marginTop: THEME.space.sm,
  },
});
