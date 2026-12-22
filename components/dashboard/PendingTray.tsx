import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { PIcon } from '@/components/ui/PIcon';
import { Card } from '@/components/ui/Card';
import { withAlpha } from '@/constants/theme';
import { useStore } from '@/lib/store';
import { type Accent, useAccent, type Palette, useTheme } from '@/lib/theme';
import type { Category, Expense } from '@/lib/types';

import { PendingRow } from './PendingRow';

type PendingTrayProps = {
  pending: Expense[];
  onReview: (expense: Expense) => void;
};

// Approximate compact row height (padding 10 + 34 icon + padding 10 + 1
// border ≈ 55). Capping at four visible rows keeps the tray from dominating
// the dashboard; anything past four scrolls inside the card.
const VISIBLE_ROW_COUNT = 4;
const APPROX_ROW_HEIGHT = 55;
const MAX_LIST_HEIGHT = VISIBLE_ROW_COUNT * APPROX_ROW_HEIGHT;
// Rows mounted at first and per "+N more" tap, so a big backlog doesn't mount
// (and re-render) every row with the dashboard.
const MAX_SHOWN = 20;

/**
 * Tray surfaces auto-detected (`status: 'pending'`) rows above the dashboard
 * timeline. Hero card totals exclude these — they only count once the user
 * confirms them. Hidden entirely when there's nothing to review.
 *
 * The whole card is a single-row accordion: tapping the header collapses or
 * expands the list. When expanded with more than {@link VISIBLE_ROW_COUNT}
 * rows, the list scrolls internally so the rest of the dashboard stays
 * reachable without paging through a wall of detections.
 */
export function PendingTray({ pending, onReview }: PendingTrayProps) {
  const { palette } = useTheme();
  const accent = useAccent();
  const categories = useStore((s) => s.categories);
  const styles = makeStyles(palette, accent);
  const [collapsed, setCollapsed] = useState<boolean>(false);
  // How many rows to mount. "+N more" raises it by MAX_SHOWN; collapsing or
  // reopening the tray resets it.
  const [limit, setLimit] = useState(MAX_SHOWN);

  const categoriesById = useMemo<Map<string, Category>>(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories],
  );

  // PIcon's `chevron` glyph points right at 0°. Rotate 90° clockwise when
  // expanded so the chevron points down toward the list below; back to 0°
  // (pointing at the badge) when collapsed.
  const chevronRotation = useSharedValue(90);
  const chevronStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${chevronRotation.value}deg` }],
  }));

  if (pending.length === 0) return null;

  const overflowing = pending.length > VISIBLE_ROW_COUNT;
  const shown = pending.slice(0, limit);
  const hiddenCount = pending.length - shown.length;

  const toggle = () => {
    const next = !collapsed;
    setCollapsed(next);
    setLimit(MAX_SHOWN);
    chevronRotation.value = withTiming(next ? 0 : 90, { duration: 180 });
  };

  return (
    <Card style={styles.card} padding={0} radius={16} elevation="sm">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`To review, ${pending.length === 1 ? '1 transaction' : `${pending.length} transactions`}`}
        accessibilityState={{ expanded: !collapsed }}
        onPress={toggle}
        style={({ pressed }) => [styles.header, pressed && styles.headerPressed]}
      >
        <Text style={styles.title}>To review</Text>
        <View style={styles.headerRight}>
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{pending.length}</Text>
          </View>
          <Animated.View style={chevronStyle}>
            <PIcon
              name="chevron"
              size={16}
              color={palette.inkMuted}
              strokeWidth={2}
            />
          </Animated.View>
        </View>
      </Pressable>
      {collapsed ? null : (
        <ScrollView
          style={overflowing ? styles.scrollableList : undefined}
          // nestedScrollEnabled is the Android knob that lets this inner
          // ScrollView consume drag gestures instead of bubbling them up to
          // the outer dashboard ScrollView.
          nestedScrollEnabled
          showsVerticalScrollIndicator={overflowing}
          bounces={false}
        >
          {shown.map((expense, i) => (
            <PendingRow
              key={expense.id}
              expense={expense}
              category={categoriesById.get(expense.categoryId)}
              isLast={i === shown.length - 1}
              onReview={onReview}
            />
          ))}
          {hiddenCount > 0 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Show ${Math.min(MAX_SHOWN, hiddenCount)} more to review, ${hiddenCount} left`}
              onPress={() => setLimit((n) => n + MAX_SHOWN)}
              style={({ pressed }) => [styles.more, pressed && styles.headerPressed]}
            >
              <Text style={[styles.moreText, { color: accent.ink }]}>
                +{hiddenCount} more
              </Text>
            </Pressable>
          ) : null}
        </ScrollView>
      )}
    </Card>
  );
}

function makeStyles(palette: Palette, accent: Accent) {
  return StyleSheet.create({
    card: {
      overflow: 'hidden',
      borderWidth: 1.5,
      borderColor: withAlpha(accent.base, 0.33),
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 14,
      paddingTop: 12,
      paddingBottom: 10,
      minHeight: 48,
    },
    headerPressed: {
      opacity: 0.7,
    },
    headerRight: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    title: {
      fontFamily: 'Inter_700Bold',
      fontSize: 13,
      letterSpacing: 0.4,
      color: palette.inkMuted,
      textTransform: 'uppercase',
    },
    badge: {
      minWidth: 22,
      height: 22,
      paddingHorizontal: 8,
      borderRadius: 11,
      backgroundColor: accent.fill,
      alignItems: 'center',
      justifyContent: 'center',
    },
    badgeText: {
      fontFamily: 'Inter_700Bold',
      fontSize: 11,
      color: accent.onFill,
    },
    scrollableList: {
      maxHeight: MAX_LIST_HEIGHT,
    },
    more: {
      minHeight: 48,
      paddingVertical: 12,
      alignItems: 'center',
      justifyContent: 'center',
    },
    moreText: {
      fontFamily: 'Inter_600SemiBold',
      fontSize: 13,
    },
  });
}
