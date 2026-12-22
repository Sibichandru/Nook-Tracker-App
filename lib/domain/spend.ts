/**
 * Pure helpers for the Budgets and Reports screens.
 */

import type { Expense } from '@/lib/types';

import { monthSpend } from './charts.ts';
import { parseISODate } from './dates.ts';

/**
 * This calendar month's spend per category, from confirmed expenses only
 * (income and pending/rejected rows are ignored). Reuses `monthSpend`, so the
 * month boundaries are the same local-calendar ones. A category with no spend
 * is absent from the map — read it with `?? 0`.
 */
export function monthSpendByCategory(
  expenses: Expense[],
  ref: Date = new Date(),
): Map<string, number> {
  const groups = new Map<string, Expense[]>();
  for (const e of expenses) {
    if (e.status !== 'confirmed') continue;
    const g = groups.get(e.categoryId);
    if (g) g.push(e);
    else groups.set(e.categoryId, [e]);
  }
  const out = new Map<string, number>();
  for (const [id, rows] of groups) out.set(id, monthSpend(rows, ref));
  return out;
}

/**
 * Days to divide by for "avg / day": the range length, or fewer if the user's
 * first confirmed expense is more recent. Counts the first day itself, never
 * below 1.
 */
export function avgDayCount(
  rangeDays: number,
  expenses: Expense[],
  today: Date = new Date(),
): number {
  let earliest: string | null = null;
  for (const e of expenses) {
    if (e.status !== 'confirmed' || e.type !== 'expense') continue;
    if (earliest === null || e.date < earliest) earliest = e.date;
  }
  if (earliest === null) return Math.max(1, rangeDays);
  const t = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  // round: a DST change makes a local day 23 or 25 hours long
  const since =
    Math.round((t.getTime() - parseISODate(earliest).getTime()) / 86_400_000) +
    1;
  return Math.max(1, Math.min(rangeDays, since));
}
