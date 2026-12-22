/**
 * Pure helpers for the dashboard's transaction list: the flat item list a
 * virtualised list renders, and which empty state to show.
 */

import type { Expense, Filters, Period } from '@/lib/types';

import { groupByDate } from './dates.ts';
import { hasSheetFilters } from './filters.ts';

export type DayHeaderItem = {
  kind: 'day';
  key: string;
  date: string;
  /** Expense amounts only; income is left out. */
  dailyTotal: number;
};

export type TxnItem = {
  kind: 'txn';
  key: string;
  expense: Expense;
  /** Closes the day's card: no divider, rounded bottom corners. */
  isLast: boolean;
};

/**
 * Newest day first: a header per day, then that day's rows newest first.
 * ponytail: no isFirst flag; the day header always opens the card.
 */
export function flattenByDay(expenses: Expense[]): (DayHeaderItem | TxnItem)[] {
  // Some store paths don't keep the array sorted, so sort here.
  const sorted = [...expenses].sort((a, b) => {
    if (a.date !== b.date) return a.date > b.date ? -1 : 1;
    return a.time > b.time ? -1 : 1;
  });
  const items: (DayHeaderItem | TxnItem)[] = [];
  for (const [date, rows] of groupByDate(sorted)) {
    const dailyTotal = rows.reduce(
      (sum, e) => sum + (e.type === 'expense' ? e.amount : 0),
      0,
    );
    items.push({ kind: 'day', key: `day:${date}`, date, dailyTotal });
    rows.forEach((expense, i) =>
      items.push({
        kind: 'txn',
        key: expense.id,
        expense,
        isLast: i === rows.length - 1,
      }),
    );
  }
  return items;
}

export type EmptyListKind = 'filtered' | 'period' | 'first-run';

/**
 * Why the list is empty: filters hide everything, the period has nothing, or
 * there is no confirmed transaction at all yet.
 */
export function emptyListKind(
  expenses: Expense[],
  filters: Filters,
  activePeriod: Period,
  activeCategoryFilter: string | null,
): EmptyListKind {
  if (activeCategoryFilter !== null || hasSheetFilters(filters, activePeriod)) {
    return 'filtered';
  }
  return expenses.some((e) => e.status === 'confirmed') ? 'period' : 'first-run';
}
