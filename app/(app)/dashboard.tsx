import { useMemo, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  AddTxnSheet,
  type AddTxnSheetRef,
} from '@/components/addTxn/AddTxnSheet';
import { DashTopBar } from '@/components/dashboard/DashTopBar';
import { FilterSheet, type FilterSheetRef } from '@/components/dashboard/FilterSheet';
import { HeroCard } from '@/components/dashboard/HeroCard';
import { NotificationAccessSetup } from '@/components/dashboard/NotificationAccessSetup';
import { PendingTray } from '@/components/dashboard/PendingTray';
import { PeriodBar } from '@/components/dashboard/PeriodBar';
import {
  PaneContext,
  paneItems,
  paneKey,
  renderPaneItem,
} from '@/components/dashboard/TransactionsPane';
import { FAB } from '@/components/ui/FAB';
import { THEME } from '@/constants/theme';
import {
  currentPeriodLabel,
  previousRange,
  rangeFor,
} from '@/lib/domain/periods';
import { parseISODate } from '@/lib/domain/dates';
import { useStore } from '@/lib/store';
import { type Palette, useTheme } from '@/lib/theme';
import type { Expense } from '@/lib/types';

const HERO_FADE_DISTANCE = 360;

export default function DashboardScreen() {
  const { palette } = useTheme();
  // Edge-to-edge: the bottom inset is the system navigation bar, which the
  // FAB and the end of the list must clear.
  const insets = useSafeAreaInsets();
  const styles = makeStyles(palette, insets.bottom);

  const expenses = useStore((s) => s.expenses);
  const activePeriod = useStore((s) => s.ui.activePeriod);
  const activeCategoryFilter = useStore((s) => s.ui.activeCategoryFilter);
  const filters = useStore((s) => s.filters);

  // From the store, not `new Date()`: it moves on when the app comes back on a
  // new day, so the period and its label follow without another re-render.
  const today = useStore((s) => s.ui.today);
  const { start, end } = useMemo(() => {
    if (activePeriod === 'custom' && filters.startDate && filters.endDate) {
      return { start: filters.startDate, end: filters.endDate };
    }
    return rangeFor(activePeriod, parseISODate(today));
  }, [activePeriod, filters.startDate, filters.endDate, today]);
  const prev = useMemo(
    () => previousRange(activePeriod, parseISODate(today)),
    [activePeriod, today],
  );

  // Pending rows live in the pending tray (iter 32). Hero card, transactions
  // pane, and trend math all count confirmed spend only.
  const expensesInPeriod = useMemo(
    () =>
      expenses.filter((e) => {
        if (e.status !== 'confirmed') return false;
        if (e.date < start || e.date > end) return false;
        if (activeCategoryFilter && e.categoryId !== activeCategoryFilter) {
          return false;
        }
        if (
          filters.categoryIds.length &&
          !filters.categoryIds.includes(e.categoryId)
        ) {
          return false;
        }
        if (
          filters.paymentMethods.length &&
          !filters.paymentMethods.includes(e.paymentMethod)
        ) {
          return false;
        }
        if (filters.minAmount !== undefined && e.amount < filters.minAmount) {
          return false;
        }
        if (filters.maxAmount !== undefined && e.amount > filters.maxAmount) {
          return false;
        }
        if (
          filters.tags.length &&
          !filters.tags.some((t) => e.tags.includes(t))
        ) {
          return false;
        }
        return true;
      }),
    [expenses, start, end, activeCategoryFilter, filters],
  );

  const total = useMemo(
    () =>
      expensesInPeriod
        .filter((e) => e.type === 'expense')
        .reduce((sum, e) => sum + e.amount, 0),
    [expensesInPeriod],
  );

  const prevTotal = useMemo(
    () =>
      expenses
        .filter(
          (e) =>
            e.status === 'confirmed' &&
            e.type === 'expense' &&
            e.date >= prev.start &&
            e.date <= prev.end,
        )
        .reduce((sum, e) => sum + e.amount, 0),
    [expenses, prev.start, prev.end],
  );

  const trendPct =
    prevTotal > 0 ? ((total - prevTotal) / prevTotal) * 100 : null;

  const label = currentPeriodLabel(activePeriod, parseISODate(today), {
    start,
    end,
  });

  // Shared scroll offset drives the hero fade/translate and topbar border.
  const scrollY = useSharedValue(0);
  const scrollHandler = useAnimatedScrollHandler({
    onScroll: (event) => {
      scrollY.value = event.contentOffset.y;
    },
  });

  const heroAnimStyle = useAnimatedStyle(() => {
    const opacity = interpolate(
      scrollY.value,
      [0, HERO_FADE_DISTANCE * 0.8],
      [1, 0],
      Extrapolation.CLAMP,
    );
    const translateY = interpolate(
      scrollY.value,
      [0, HERO_FADE_DISTANCE],
      [0, -80],
      Extrapolation.CLAMP,
    );
    return { opacity, transform: [{ translateY }] };
  });

  const pending = useMemo(
    () => expenses.filter((e) => e.status === 'pending'),
    [expenses],
  );

  const sheetRef = useRef<AddTxnSheetRef>(null);
  const filterSheetRef = useRef<FilterSheetRef>(null);
  const handleAddExpense = () => sheetRef.current?.openCreate();
  const handleTxnPress = (expense: Expense) =>
    sheetRef.current?.openEdit(expense);
  const handleReviewPending = (expense: Expense) =>
    sheetRef.current?.openReview(expense);
  // Holds only stable values, so the compiler builds it once.
  const paneHandlers = { onPressExpense: handleTxnPress, filterSheetRef };
  const listItems = paneItems(expensesInPeriod);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <DashTopBar scrollY={scrollY} />
      <PaneContext.Provider value={paneHandlers}>
        <Animated.FlatList
          data={listItems}
          renderItem={renderPaneItem}
          keyExtractor={paneKey}
          initialNumToRender={12}
          maxToRenderPerBatch={10}
          windowSize={7}
          // Clipped-subview removal (on by default on Android) can drop the
          // pinned chips, whose frame has scrolled away while they show.
          removeClippedSubviews={false}
          onScroll={scrollHandler}
          scrollEventThrottle={16}
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          // The top sections live in the list header (one cell, not
          // virtualised, so a section that renders null leaves no gap).
          ListHeaderComponent={
            <>
              <PeriodBar />
              <NotificationAccessSetup />
              <PendingTray pending={pending} onReview={handleReviewPending} />
              <Animated.View style={heroAnimStyle}>
                <HeroCard
                  label={label}
                  total={total}
                  trendPct={trendPct}
                  expenses={expensesInPeriod}
                />
              </Animated.View>
            </>
          }
          ListHeaderComponentStyle={styles.top}
          // FilterChips pins below the top bar so the category switcher stays
          // reachable as transactions scroll beneath it. With a list header,
          // sticky indices count the header as 0, so the chips (item 0) are 1.
          stickyHeaderIndices={[1]}
        />
      </PaneContext.Provider>
      <View style={styles.fabPin}>
        <FAB onPress={handleAddExpense} accessibilityLabel="Add transaction" />
      </View>
      <AddTxnSheet ref={sheetRef} />
      <FilterSheet ref={filterSheetRef} />
    </SafeAreaView>
  );
}

function makeStyles(palette: Palette, bottomInset: number) {
  return StyleSheet.create({
    safe: {
      flex: 1,
      backgroundColor: palette.bg,
    },
    scroll: {
      flex: 1,
    },
    scrollContent: {
      padding: 16,
      // Clears the FAB: the old 14 gap + 40 tail spacer + 120 padding.
      paddingBottom: 174 + bottomInset,
    },
    // Same page gap as Search.
    top: {
      gap: THEME.space.lg,
      marginBottom: THEME.space.lg,
    },
    fabPin: {
      position: 'absolute',
      right: 18,
      bottom: 22 + bottomInset,
    },
  });
}
