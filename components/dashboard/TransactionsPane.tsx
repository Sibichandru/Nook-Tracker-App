import { router } from 'expo-router';
import { createContext, type RefObject, useContext } from 'react';
import {
  Alert,
  type ListRenderItemInfo,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import {
  type DayHeaderItem,
  emptyListKind,
  type EmptyListKind,
  flattenByDay,
  type TxnItem,
} from '@/lib/domain/txnList';
import { useStore } from '@/lib/store';
import { type Palette, useTheme } from '@/lib/theme';
import type { Expense } from '@/lib/types';

import { DateGroupHeader } from './DateGroupHeader';
import { FilterChips } from './FilterChips';
import type { FilterSheetRef } from './FilterSheet';
import { TxnRow } from './TxnRow';

/**
 * Cells of the dashboard's virtualised list: the sticky filter chips, then
 * either the "Transactions" title and day-grouped rows, or an empty state.
 * Each day's card is drawn in pieces: the header cell carries the top edge,
 * the last row of the day the bottom edge.
 */
export type PaneItem =
  | { kind: 'chips'; key: 'chips' }
  | { kind: 'title'; key: 'title'; count: number }
  | { kind: 'empty'; key: 'empty' }
  | DayHeaderItem
  | TxnItem;

const CHIPS: PaneItem = { kind: 'chips', key: 'chips' };
const EMPTY: PaneItem = { kind: 'empty', key: 'empty' };

/** Index 0 is always the chips. `expenses` are already period-filtered. */
export function paneItems(expenses: Expense[]): PaneItem[] {
  if (expenses.length === 0) return [CHIPS, EMPTY];
  return [
    CHIPS,
    { kind: 'title', key: 'title', count: expenses.length },
    ...flattenByDay(expenses),
  ];
}

type PaneHandlers = {
  onPressExpense: (expense: Expense) => void;
  filterSheetRef: RefObject<FilterSheetRef | null>;
};

/** Provided by the dashboard. Keep the value stable or every cell re-renders. */
export const PaneContext = createContext<PaneHandlers>({
  onPressExpense: () => {},
  filterSheetRef: { current: null },
});

export const paneKey = (item: PaneItem) => item.key;

export function renderPaneItem({ item }: ListRenderItemInfo<PaneItem>) {
  switch (item.kind) {
    case 'chips':
      return <ChipsCell />;
    case 'title':
      return <TitleCell count={item.count} />;
    case 'empty':
      return <EmptyState />;
    case 'day':
      return <DayCell date={item.date} dailyTotal={item.dailyTotal} />;
    case 'txn':
      return <TxnCell expense={item.expense} isLast={item.isLast} />;
  }
}

function confirmDelete(expense: Expense) {
  Alert.alert('Delete this transaction?', 'This cannot be undone.', [
    { text: 'Cancel', style: 'cancel' },
    {
      text: 'Delete',
      style: 'destructive',
      onPress: () => {
        useStore
          .getState()
          .deleteExpense(expense.id)
          .catch(() => Alert.alert('Could not delete', 'Please try again.'));
      },
    },
  ]);
}

/** Clears what the empty state counts as filters: sheet filters and the chip. */
function clearFilters() {
  const s = useStore.getState();
  s.setFilters({
    categoryIds: [],
    paymentMethods: [],
    tags: [],
    minAmount: undefined,
    maxAmount: undefined,
    startDate: undefined,
    endDate: undefined,
  });
  s.setActiveCategoryFilter(null);
  // A custom range is a sheet filter; without it, fall back to the default.
  if (s.ui.activePeriod === 'custom') s.setActivePeriod('month');
}

function ChipsCell() {
  const styles = makeStyles(useTheme().palette);
  const { filterSheetRef } = useContext(PaneContext);
  return (
    <View style={styles.stickyFilters}>
      <FilterChips filterSheetRef={filterSheetRef} />
    </View>
  );
}

function TitleCell({ count }: { count: number }) {
  const styles = makeStyles(useTheme().palette);
  return (
    <View style={styles.titleRow}>
      <Text style={styles.title}>Transactions</Text>
      <Text style={styles.count}>{count}</Text>
    </View>
  );
}

function DayCell({ date, dailyTotal }: { date: string; dailyTotal: number }) {
  const styles = makeStyles(useTheme().palette);
  return (
    <View style={styles.cardTop}>
      <DateGroupHeader date={date} dailyTotal={dailyTotal} />
    </View>
  );
}

function TxnCell({ expense, isLast }: { expense: Expense; isLast: boolean }) {
  const styles = makeStyles(useTheme().palette);
  const categories = useStore((s) => s.categories);
  const density = useStore((s) => s.settings.density);
  const { onPressExpense } = useContext(PaneContext);
  return (
    <View style={[styles.cardSide, isLast && styles.cardBottom]}>
      <TxnRow
        expense={expense}
        category={categories.find((c) => c.id === expense.categoryId)}
        density={density}
        isLast={isLast}
        onPress={onPressExpense}
        onDelete={confirmDelete}
      />
    </View>
  );
}

const EMPTY_TITLE: Record<EmptyListKind, string> = {
  filtered: 'Nothing matches these filters',
  period: 'Nothing in this period',
  'first-run': 'No transactions yet',
};

function EmptyState() {
  const styles = makeStyles(useTheme().palette);
  const expenses = useStore((s) => s.expenses);
  const filters = useStore((s) => s.filters);
  const activePeriod = useStore((s) => s.ui.activePeriod);
  const activeCategoryFilter = useStore((s) => s.ui.activeCategoryFilter);
  const captureOn = useStore((s) => s.settings.notificationCaptureEnabled);
  const kind = emptyListKind(
    expenses,
    filters,
    activePeriod,
    activeCategoryFilter,
  );

  return (
    <Card padding={28} radius={20} elevation="sm" style={styles.emptyCard}>
      <View style={styles.empty}>
        <Text style={styles.emptyText}>{EMPTY_TITLE[kind]}</Text>
        {kind === 'filtered' ? (
          <View style={styles.emptyAction}>
            <Button
              label="Clear filters"
              variant="secondary"
              size="sm"
              onPress={clearFilters}
            />
          </View>
        ) : (
          <Text style={styles.emptyHint}>
            {kind === 'period'
              ? 'Tap + to add a transaction'
              : 'Tap + to add your first one'}
          </Text>
        )}
        {kind === 'first-run' && !captureOn ? (
          <>
            <Text style={[styles.emptyHint, styles.captureHint]}>
              Tuckaway can also pick up payments from bank and UPI
              notifications for you to review.
            </Text>
            <View style={styles.emptyAction}>
              <Button
                label="Set up Capture"
                variant="secondary"
                size="sm"
                onPress={() => router.push('/settings' as never)}
              />
            </View>
          </>
        ) : null}
      </View>
    </Card>
  );
}

function makeStyles(palette: Palette) {
  return StyleSheet.create({
    stickyFilters: {
      // Opaque background hides transactions scrolling underneath. The
      // negative horizontal margin lets the background span the full
      // dashboard width even though the list content pads in by 16.
      backgroundColor: palette.bg,
      marginHorizontal: -16,
      paddingHorizontal: 16,
      paddingVertical: 4,
    },
    titleRow: {
      flexDirection: 'row',
      alignItems: 'baseline',
      gap: 8,
      paddingHorizontal: 4,
      marginTop: 14,
    },
    title: {
      fontFamily: 'DMSerifDisplay_400Regular',
      fontSize: 20,
      color: palette.ink,
      letterSpacing: -0.4,
    },
    count: {
      fontFamily: 'Inter_500Medium',
      fontSize: 13,
      color: palette.inkMuted,
    },
    // The day card (Card, radius 16) split across cells. No elevation: a
    // shadow per cell would draw lines where the cells meet.
    cardTop: {
      marginTop: 12,
      backgroundColor: palette.surface,
      borderColor: palette.border,
      borderWidth: 1,
      borderBottomWidth: 0,
      borderTopLeftRadius: 16,
      borderTopRightRadius: 16,
    },
    cardSide: {
      backgroundColor: palette.surface,
      borderColor: palette.border,
      borderLeftWidth: 1,
      borderRightWidth: 1,
    },
    cardBottom: {
      borderBottomWidth: 1,
      borderBottomLeftRadius: 16,
      borderBottomRightRadius: 16,
      overflow: 'hidden',
    },
    emptyCard: {
      marginTop: 14,
    },
    empty: {
      alignItems: 'center',
      gap: 4,
    },
    emptyText: {
      fontFamily: 'Inter_600SemiBold',
      fontSize: 15,
      color: palette.inkMuted,
    },
    emptyHint: {
      fontFamily: 'Inter_400Regular',
      fontSize: 13,
      color: palette.inkSoft,
    },
    captureHint: {
      marginTop: 12,
      textAlign: 'center',
    },
    emptyAction: {
      marginTop: 8,
    },
  });
}
