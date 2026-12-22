/**
 * Pure helpers for the recurring-expense engine.
 *
 * The engine itself (which inserts into SQLite) lives in `lib/store.ts` as the
 * `runRecurringEngine` action. This module is side-effect-free so it's easy
 * to test and reason about.
 */

import { addDays } from 'date-fns/addDays';
import { addMonths } from 'date-fns/addMonths';
import { addWeeks } from 'date-fns/addWeeks';
import { format } from 'date-fns/format';
import { getDate } from 'date-fns/getDate';
import { getDay } from 'date-fns/getDay';
import { getDaysInMonth } from 'date-fns/getDaysInMonth';
import { setDate } from 'date-fns/setDate';
import { startOfWeek } from 'date-fns/startOfWeek';

import type { RecurringExpense } from '@/lib/types';

// date-fns' add*/setDate/startOfWeek all operate on *local* calendar fields
// (startOfWeek snaps to local midnight) — parsing and formatting must match
// that, or a positive/negative UTC offset silently shifts the date by a day.
// `new Date(isoString)` parses as UTC midnight, which is NOT local midnight,
// so every `YYYY-MM-DD` from the rule is parsed through this instead.
const toISODate = (d: Date): string => format(d, 'yyyy-MM-dd');

const parseISODate = (iso: string): Date => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
};

const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function ordinal(n: number): string {
  const suffixes = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return `${n}${suffixes[(v - 20) % 10] ?? suffixes[v] ?? suffixes[0]}`;
}

function dailyOccurrences(rule: RecurringExpense, asOf: Date): string[] {
  const occurrences: string[] = [];
  let next = rule.lastGenerated
    ? addDays(parseISODate(rule.lastGenerated), 1)
    : parseISODate(rule.startDate);
  let guard = 0;
  // Guardrail: stop after 366 iterations to avoid runaway loops if the data
  // is corrupt (e.g. a startDate 10 years in the past).
  while (next <= asOf && guard < 366) {
    occurrences.push(toISODate(next));
    next = addDays(next, 1);
    guard++;
  }
  return occurrences;
}

function monthlyOccurrences(rule: RecurringExpense, asOf: Date): string[] {
  const interval = Math.max(1, rule.intervalCount);
  const startDate = parseISODate(rule.startDate);
  const targetDay = rule.byMonthDay ?? getDate(startDate);

  const snapToTargetDay = (date: Date): Date =>
    setDate(date, Math.min(targetDay, getDaysInMonth(date)));

  const stepMonth = (date: Date): Date =>
    snapToTargetDay(addMonths(date, interval));

  const occurrences: string[] = [];
  let next: Date;
  if (rule.lastGenerated) {
    next = stepMonth(parseISODate(rule.lastGenerated));
  } else {
    // First occurrence: snap to the target day within startDate's own
    // month. If that day already passed this month, roll to the next one —
    // otherwise a rule created on the 3rd for "day 31" would wrongly fire
    // immediately on the 3rd instead of waiting for the 31st.
    const firstCandidate = snapToTargetDay(startDate);
    next = firstCandidate >= startDate ? firstCandidate : stepMonth(firstCandidate);
  }
  let guard = 0;
  // Guardrail: 240 months (20 years) is far beyond any realistic use.
  while (next <= asOf && guard < 240) {
    occurrences.push(toISODate(next));
    next = stepMonth(next);
    guard++;
  }
  return occurrences;
}

function weeklyOccurrences(rule: RecurringExpense, asOf: Date): string[] {
  const interval = Math.max(1, rule.intervalCount);
  const startDate = parseISODate(rule.startDate);
  const after = rule.lastGenerated ? parseISODate(rule.lastGenerated) : null;
  const weekDays = rule.byWeekDays.length
    ? [...rule.byWeekDays].sort((a, b) => a - b)
    : [getDay(startDate)];

  const occurrences: string[] = [];
  let weekStart = startOfWeek(startDate, { weekStartsOn: 1 });
  let guard = 0;
  // Guardrail: 520 weeks (10 years) is far beyond any realistic use.
  while (weekStart <= asOf && guard < 520) {
    for (const weekday of weekDays) {
      // weekStart is Monday-based (offset 0); weekday is 0=Sun..6=Sat.
      const offset = (weekday + 6) % 7;
      const candidate = addDays(weekStart, offset);
      if (candidate < startDate) continue;
      if (after && candidate <= after) continue;
      if (candidate > asOf) continue;
      occurrences.push(toISODate(candidate));
    }
    weekStart = addWeeks(weekStart, interval);
    guard++;
  }
  return occurrences;
}

/**
 * Returns the ISO dates between (lastGenerated || startDate) and asOf that the
 * rule should materialize. Each date is produced exactly once, regardless of
 * how many times this function is called — idempotency comes from the rule's
 * `lastGenerated` cursor being advanced by the caller after applying.
 *
 * Inactive rules produce no occurrences.
 */
export function computeOccurrences(
  rule: RecurringExpense,
  asOf: Date = new Date(),
): string[] {
  if (!rule.active) return [];

  switch (rule.frequency) {
    case 'daily':
      return dailyOccurrences(rule, asOf);
    case 'weekly':
      return weeklyOccurrences(rule, asOf);
    case 'monthly':
      return monthlyOccurrences(rule, asOf);
  }
}

/** Human-readable schedule description for display, e.g. in the recurring list. */
export function describeFrequency(rule: RecurringExpense): string {
  switch (rule.frequency) {
    case 'daily':
      return 'Every day';
    case 'weekly': {
      const days = rule.byWeekDays.length
        ? [...rule.byWeekDays]
            .sort((a, b) => a - b)
            .map((d) => WEEKDAY_SHORT[d])
        : [WEEKDAY_SHORT[getDay(parseISODate(rule.startDate))]];
      return rule.intervalCount > 1
        ? `Every ${rule.intervalCount} weeks on ${days.join(', ')}`
        : `Every week on ${days.join(', ')}`;
    }
    case 'monthly': {
      const day = rule.byMonthDay ?? getDate(parseISODate(rule.startDate));
      return rule.intervalCount > 1
        ? `Every ${rule.intervalCount} months on the ${ordinal(day)}`
        : `Every month on the ${ordinal(day)}`;
    }
  }
}
