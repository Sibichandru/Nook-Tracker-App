import * as Haptics from 'expo-haptics';
import { useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { IconCircle } from '@/components/ui/IconCircle';
import { PIcon } from '@/components/ui/PIcon';
import { categoryColor, categoryIcon } from '@/components/ui/categoryVisuals';
import { withAlpha } from '@/constants/theme';
import { formatINR } from '@/lib/domain/currency';
import { rowTime } from '@/lib/domain/dates';
import { useStore } from '@/lib/store';
import { type Palette, useTheme } from '@/lib/theme';
import type { Category, Expense } from '@/lib/types';

type PendingRowProps = {
  expense: Expense;
  category: Category | undefined;
  isLast?: boolean;
  onReview: (expense: Expense) => void;
};

/**
 * A `status: 'pending'` captured item from the notification listener.
 *
 *   - Tick:  confirms the row. Opens the review sheet if category is still
 *            'uncategorized' (the parser doesn't infer categories), otherwise
 *            flips status directly with a success haptic.
 *   - Cross: asks to confirm, then rejects. A rejected row loses its note
 *            and merchant and stays hidden, so the same payment isn't
 *            captured again.
 *   - Body:  opens the review sheet prefilled for edit-and-confirm.
 */
export function PendingRow({
  expense,
  category,
  isLast = false,
  onReview,
}: PendingRowProps) {
  const { palette } = useTheme();
  const styles = makeStyles(palette, isLast);
  const confirmExpense = useStore((s) => s.confirmExpense);
  const rejectExpense = useStore((s) => s.rejectExpense);
  // True while the remove prompt is open or the removal is running.
  const removing = useRef(false);
  const [busy, setBusy] = useState<'confirm' | 'reject' | null>(null);

  const isUncategorized = expense.categoryId === 'uncategorized';
  const iconColor = category ? categoryColor(category) : palette.inkSoft;
  const iconName = category ? categoryIcon(category) : 'wallet';
  const isIncome = expense.type === 'income';
  const amountColor = isIncome ? palette.positive : palette.ink;
  const sign = isIncome ? '+' : '';
  const time = rowTime(expense);
  const categoryName = category?.name ?? 'Uncategorized';

  const handleConfirm = async () => {
    if (busy) return;
    if (isUncategorized) {
      onReview(expense);
      return;
    }
    setBusy('confirm');
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
      () => {},
    );
    await confirmExpense(expense.id)
      .catch(() => showFailure('Could not confirm'))
      .finally(() => setBusy(null));
  };

  const doReject = async () => {
    setBusy('reject');
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    await rejectExpense(expense.id)
      .catch(() => showFailure('Could not remove'))
      .finally(() => {
        setBusy(null);
        removing.current = false;
      });
  };

  // Same wording as the review sheet's remove prompt (AddTxnSheet).
  const handleReject = () => {
    if (busy || removing.current) return;
    removing.current = true;
    Alert.alert(
      'Remove this?',
      'It will be removed from your to-review list, and its text and merchant name deleted.',
      [
        {
          text: 'Cancel',
          style: 'cancel',
          onPress: () => {
            removing.current = false;
          },
        },
        { text: 'Remove', style: 'destructive', onPress: doReject },
      ],
      {
        onDismiss: () => {
          removing.current = false;
        },
      },
    );
  };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Review ${isIncome ? 'income ' : ''}${formatINR(expense.amount)}${expense.merchant ? ` from ${expense.merchant}` : ''}, ${categoryName}`}
      onPress={() => onReview(expense)}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <IconCircle name={iconName} color={iconColor} size={34} />
      <View style={styles.middle}>
        <Text style={styles.merchant} numberOfLines={1}>
          {expense.merchant ?? 'Unknown source'}
        </Text>
        <View style={styles.meta}>
          <Text style={[styles.metaText, styles.shrink]} numberOfLines={1}>
            {isUncategorized ? 'Tap to categorize' : categoryName}
          </Text>
          {time ? (
            <>
              <Text style={styles.metaDot}>·</Text>
              <Text style={styles.metaText}>{time}</Text>
            </>
          ) : null}
        </View>
      </View>
      <Text style={[styles.amount, { color: amountColor }]}>
        {sign}
        {formatINR(expense.amount)}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Remove this"
        onPress={handleReject}
        disabled={busy !== null}
        hitSlop={10}
        style={({ pressed }) => [
          styles.actionButton,
          styles.rejectButton,
          pressed && styles.actionPressed,
        ]}
      >
        {busy === 'reject' ? (
          <ActivityIndicator size="small" color={palette.negative} />
        ) : (
          <PIcon
            name="close"
            size={14}
            color={palette.negative}
            strokeWidth={2.5}
          />
        )}
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          isUncategorized ? 'Review and confirm' : 'Confirm transaction'
        }
        onPress={handleConfirm}
        disabled={busy !== null}
        hitSlop={10}
        style={({ pressed }) => [
          styles.actionButton,
          styles.confirmButton,
          pressed && styles.actionPressed,
        ]}
      >
        {busy === 'confirm' ? (
          <ActivityIndicator size="small" color={palette.positive} />
        ) : (
          <PIcon
            name="check"
            size={14}
            color={palette.positive}
            strokeWidth={2.5}
          />
        )}
      </Pressable>
    </Pressable>
  );
}

// Same pattern as the app's other failure alerts.
function showFailure(title: string) {
  Alert.alert(title, 'Please try again.');
}

function makeStyles(palette: Palette, isLast: boolean) {
  return StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingHorizontal: 14,
      paddingVertical: 10,
      borderBottomWidth: isLast ? 0 : 1,
      borderBottomColor: palette.border,
    },
    pressed: {
      backgroundColor: palette.surfaceAlt,
    },
    middle: {
      flex: 1,
      gap: 2,
    },
    merchant: {
      fontFamily: 'Inter_600SemiBold',
      fontSize: 14,
      color: palette.ink,
    },
    meta: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    metaText: {
      fontFamily: 'Inter_400Regular',
      fontSize: 11.5,
      color: palette.inkMuted,
    },
    // Truncates instead of running under the amount on narrow phones.
    shrink: {
      flexShrink: 1,
    },
    metaDot: {
      fontSize: 11,
      color: palette.inkSoft,
    },
    amount: {
      fontFamily: 'Inter_600SemiBold',
      fontSize: 14,
      fontVariant: ['tabular-nums'],
      marginRight: 4,
    },
    actionButton: {
      width: 28,
      height: 28,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
    },
    actionPressed: {
      opacity: 0.6,
    },
    // Each button's 28dp circle plus hitSlop 10 is a 48dp target. The extra
    // margin keeps the ✕ and ✓ targets from overlapping.
    confirmButton: {
      marginLeft: 10,
      backgroundColor: withAlpha(palette.positive, 0.1),
      borderColor: withAlpha(palette.positive, 0.33),
    },
    rejectButton: {
      backgroundColor: withAlpha(palette.negative, 0.1),
      borderColor: withAlpha(palette.negative, 0.33),
    },
  });
}
