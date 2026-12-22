/**
 * Date helpers. `fmtDay` is ported from the Paisa design's tokens.jsx and
 * produces 'Today' / 'Yesterday' / 'Wed, 22 Apr' style labels in en-IN locale.
 */

import type { Expense } from '@/lib/types';

/**
 * Local-calendar `YYYY-MM-DD`. Never use `toISOString()` for date keys — it
 * gives the UTC day, which is off by one around local midnight (e.g. IST).
 */
export const toISODate = (d: Date): string => {
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
};

/** Parses `YYYY-MM-DD` as local midnight (`new Date(iso)` would be UTC). */
export const parseISODate = (iso: string): Date => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
};

const DAY = new Intl.DateTimeFormat('en-IN', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
});

export function fmtDay(iso: string, today: Date = new Date()): string {
  const d = parseISODate(iso);
  if (iso === toISODate(today)) return 'Today';
  const yest = new Date(today);
  yest.setDate(today.getDate() - 1);
  if (iso === toISODate(yest)) return 'Yesterday';
  return DAY.format(d);
}

const TIME = new Intl.DateTimeFormat('en-IN', {
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
});

const DATE = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

/**
 * `HH:MM` → "2:05 pm"; "00:00" → "12:00 am". Always formats. Recurring-generated
 * and imported rows have no real time and store "00:00", so callers that know a
 * row is one of those decide for themselves whether to show the time.
 * Returns '' only for malformed input.
 */
export function fmtTime(hhmm: string): string {
  if (!hhmm) return '';
  const [h, m] = hhmm.split(':').map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return '';
  return TIME.format(new Date(2000, 0, 1, h, m));
}

/**
 * Time shown on a list row. Recurring and imported rows store "00:00" for
 * "no time", and nothing on the row says which it is, so "00:00" shows no time
 * unless the row is a captured notification (those carry the real time). A
 * manual entry at exactly midnight therefore shows no time either.
 */
export function rowTime(e: Pick<Expense, 'source' | 'time'>): string {
  if (e.time === '00:00' && e.source !== 'notification') return '';
  return fmtTime(e.time);
}

/** `YYYY-MM-DD` → "22 Dec 2026" (en-IN). */
export function fmtDate(iso: string): string {
  return DATE.format(parseISODate(iso));
}

/**
 * Group items by `date` field preserving insertion order. Assumes items are
 * already sorted (newest-first is typical for transactions).
 */
export function groupByDate<T extends { date: string }>(
  items: T[],
): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const item of items) {
    const arr = map.get(item.date);
    if (arr) arr.push(item);
    else map.set(item.date, [item]);
  }
  return map;
}
