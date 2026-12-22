/**
 * Pure helpers for the filter sheet: which sheet filters are on, and custom
 * date-range checks. The category chip row and the period tabs are separate
 * controls and are not counted here.
 */

import type { Filters, Period } from '@/lib/types';

/**
 * Number of filter groups set in the sheet: categories, payment methods,
 * amount range, tags and a custom date range. Pass the active period so a
 * stale custom range is ignored once another period tab is selected.
 */
export function countSheetFilters(
  f: Filters,
  activePeriod: Period = f.period,
): number {
  let n = 0;
  if (f.categoryIds.length > 0) n += 1;
  if (f.paymentMethods.length > 0) n += 1;
  if (f.minAmount !== undefined || f.maxAmount !== undefined) n += 1;
  if (f.tags.length > 0) n += 1;
  if (activePeriod === 'custom' && (f.startDate || f.endDate)) n += 1;
  return n;
}

export function hasSheetFilters(
  f: Filters,
  activePeriod: Period = f.period,
): boolean {
  return countSheetFilters(f, activePeriod) > 0;
}

/** A custom range can be applied only once both dates are set. */
export function isCustomRangeComplete(f: {
  startDate?: string;
  endDate?: string;
}): boolean {
  return Boolean(f.startDate && f.endDate);
}

/** Swaps the dates when start is after end (ISO dates compare as strings). */
export function normalizeRange(
  startDate: string | undefined,
  endDate: string | undefined,
): { startDate?: string; endDate?: string } {
  if (startDate && endDate && startDate > endDate) {
    return { startDate: endDate, endDate: startDate };
  }
  return { startDate, endDate };
}
