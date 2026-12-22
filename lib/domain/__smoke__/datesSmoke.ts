/**
 * Smoke tests for local-calendar date keys and ranges.
 *
 * Run: `npm run smoke:dates` (runs under Asia/Kolkata and America/Los_Angeles).
 *
 * All Dates are built with the local constructor so fixtures are
 * zone-independent. A failure means a date key is off by a day in some zone.
 */

import { strict as assert } from 'node:assert';

import { dailyTotals, monthlyTotalsAsDaily } from '../charts.ts';
import { fmtDate, fmtDay, fmtTime, parseISODate, rowTime, toISODate } from '../dates.ts';
import { avgDayCount, monthSpendByCategory } from '../spend.ts';
import { currentPeriodLabel, previousRange, rangeFor } from '../periods.ts';
import { emptyDraft } from '../transactionDraft.ts';
import { flattenByDay } from '../txnList.ts';
import type { Expense } from '../../types.ts';

const checks: { name: string; run: () => void }[] = [];
const check = (name: string, run: () => void) => checks.push({ name, run });

const ref = new Date(2026, 11, 18, 14, 0); // Fri 18 Dec 2026, local

check('rangeFor day/week/month/year', () => {
  assert.deepEqual(rangeFor('day', ref), { start: '2026-12-18', end: '2026-12-18' });
  assert.deepEqual(rangeFor('week', ref), { start: '2026-12-14', end: '2026-12-20' });
  assert.deepEqual(rangeFor('month', ref), { start: '2026-12-01', end: '2026-12-31' });
  assert.deepEqual(rangeFor('year', ref), { start: '2026-01-01', end: '2026-12-31' });
});

check('rangeFor month end edge cases', () => {
  assert.equal(rangeFor('month', new Date(2026, 0, 31, 23, 30)).end, '2026-01-31');
  assert.equal(rangeFor('month', new Date(2026, 1, 10)).end, '2026-02-28');
});

check('previousRange month', () => {
  assert.deepEqual(previousRange('month', ref), { start: '2026-11-01', end: '2026-11-30' });
});

check('emptyDraft uses the local day', () => {
  const early = emptyDraft(new Date(2026, 11, 18, 2, 0));
  assert.equal(early.date, '2026-12-18');
  assert.equal(early.time, '02:00');
  const late = emptyDraft(new Date(2026, 11, 18, 23, 30));
  assert.equal(late.date, '2026-12-18');
  assert.equal(late.time, '23:30');
});

check('toISODate / parseISODate round-trip', () => {
  assert.equal(toISODate(parseISODate('2026-03-01')), '2026-03-01');
});

check('fmtDay Today / Yesterday', () => {
  assert.equal(fmtDay('2026-12-18', ref), 'Today');
  assert.equal(fmtDay('2026-12-17', ref), 'Yesterday');
});

// The day header passes the store's `ui.today` as the reference; when that
// moves on at midnight, the same row's label must move with it.
check('fmtDay follows the reference day across midnight and a year end', () => {
  const nextDay = parseISODate('2026-12-19');
  assert.equal(fmtDay('2026-12-19', nextDay), 'Today');
  assert.equal(fmtDay('2026-12-18', nextDay), 'Yesterday');
  assert.equal(fmtDay('2026-12-17', nextDay), 'Thu, 17 Dec');
  const newYear = parseISODate('2027-01-01');
  assert.equal(fmtDay('2027-01-01', newYear), 'Today');
  assert.equal(fmtDay('2026-12-31', newYear), 'Yesterday');
});

check('dailyTotals keys are local days', () => {
  const out = dailyTotals([], 3, new Date(2026, 11, 18, 2, 0));
  assert.deepEqual(out.map((d) => d.date), ['2026-12-16', '2026-12-17', '2026-12-18']);
});

check('monthlyTotalsAsDaily buckets by local month', () => {
  const e = { date: '2026-12-01', amount: 50, type: 'expense' } as Expense;
  assert.deepEqual(monthlyTotalsAsDaily([e], 1, ref), [{ date: '2026-12-01', amount: 50 }]);
});

check('fmtTime: 12-hour, midnight is 12:00 am', () => {
  assert.equal(fmtTime('14:05'), '2:05 pm');
  assert.equal(fmtTime('09:30'), '9:30 am');
  assert.equal(fmtTime('00:00'), '12:00 am');
  assert.equal(fmtTime('12:00'), '12:00 pm');
  assert.equal(fmtTime(''), '');
});

check('rowTime: 00:00 shows no time unless captured from a notification', () => {
  assert.equal(rowTime({ source: 'recurring', time: '00:00' }), '');
  assert.equal(rowTime({ source: 'manual', time: '00:00' }), ''); // CSV import or manual
  assert.equal(rowTime({ source: 'notification', time: '00:00' }), '12:00 am');
  assert.equal(rowTime({ source: 'manual', time: '14:05' }), '2:05 pm');
  assert.equal(rowTime({ source: 'recurring', time: '09:30' }), '9:30 am');
});

check('fmtDate: day month year', () => {
  assert.equal(fmtDate('2026-12-22'), '22 Dec 2026');
  assert.equal(fmtDate('2026-01-01'), '1 Jan 2026');
});

const spendRow = (over: Partial<Expense>): Expense =>
  ({
    id: 'x',
    amount: 100,
    type: 'expense',
    categoryId: 'food',
    date: '2026-12-10',
    status: 'confirmed',
    ...over,
  }) as Expense;

check('monthSpendByCategory: month edges, income and unconfirmed excluded', () => {
  const m = monthSpendByCategory(
    [
      spendRow({ date: '2026-12-01', amount: 10 }),
      spendRow({ date: '2026-12-31', amount: 20 }),
      spendRow({ date: '2026-11-30', amount: 999 }),
      spendRow({ date: '2027-01-01', amount: 999 }),
      spendRow({ type: 'income', amount: 500 }),
      spendRow({ status: 'pending', amount: 700 }),
      spendRow({ status: 'rejected', amount: 800 }),
      spendRow({ categoryId: 'rent', amount: 5 }),
    ],
    ref,
  );
  assert.equal(m.get('food'), 30);
  assert.equal(m.get('rent'), 5);
  assert.equal(m.get('travel') ?? 0, 0);
});

check('avgDayCount: limited by earliest confirmed expense, min 1', () => {
  const today = new Date(2026, 11, 22, 10, 0);
  const at = (date: string, over: Partial<Expense> = {}) => spendRow({ date, ...over });
  assert.equal(avgDayCount(365, [at('2026-12-22')], today), 1);
  assert.equal(avgDayCount(365, [at('2026-12-20')], today), 3);
  assert.equal(avgDayCount(30, [at('2025-01-01')], today), 30);
  assert.equal(avgDayCount(30, [], today), 30);
  // pending/income rows do not count as "has data"
  assert.equal(
    avgDayCount(30, [at('2026-12-01', { status: 'pending' }), at('2026-12-21')], today),
    2,
  );
  assert.equal(avgDayCount(30, [at('2026-12-30')], today), 1);
});

check('currentPeriodLabel: custom names the range, year only when needed', () => {
  const custom = (start: string, end: string) =>
    currentPeriodLabel('custom', ref, { start, end });
  assert.equal(custom('2026-10-01', '2026-12-15'), 'Spent 1 Oct – 15 Dec');
  assert.equal(custom('2025-10-01', '2026-01-15'), 'Spent 1 Oct 2025 – 15 Jan 2026');
  assert.equal(custom('2027-01-01', '2027-01-31'), 'Spent 1 Jan 2027 – 31 Jan 2027');
  assert.equal(currentPeriodLabel('custom', ref), 'Spent');
  assert.equal(
    currentPeriodLabel('month', ref, { start: '2026-12-01', end: '2026-12-31' }),
    'Spent in December',
  );
});

const txn = (
  id: string,
  date: string,
  time: string,
  amount = 100,
  type: Expense['type'] = 'expense',
): Expense => ({ id, date, time, amount, type }) as Expense;

check('flattenByDay: empty list', () => {
  assert.deepEqual(flattenByDay([]), []);
});

check('flattenByDay: one day, one row is both the only and last row', () => {
  const a = txn('a', '2026-12-18', '09:00', 40);
  assert.deepEqual(flattenByDay([a]), [
    { kind: 'day', key: 'day:2026-12-18', date: '2026-12-18', dailyTotal: 40 },
    { kind: 'txn', key: 'a', expense: a, isLast: true },
  ]);
});

check('flattenByDay: several days unsorted, newest first, last flag per day', () => {
  const a = txn('a', '2026-12-16', '10:00', 10);
  const b = txn('b', '2026-12-18', '09:00', 20);
  const c = txn('c', '2026-12-18', '21:00', 30);
  const d = txn('d', '2026-12-17', '08:00', 40);
  const out = flattenByDay([a, b, c, d]);
  assert.deepEqual(
    out.map((i) => (i.kind === 'day' ? i.key : `${i.key}${i.isLast ? '!' : ''}`)),
    ['day:2026-12-18', 'c', 'b!', 'day:2026-12-17', 'd!', 'day:2026-12-16', 'a!'],
  );
});

check('flattenByDay: input already newest-first keeps its order', () => {
  const rows = [
    txn('c', '2026-12-18', '21:00'),
    txn('b', '2026-12-18', '09:00'),
    txn('a', '2026-12-17', '23:59'),
  ];
  const ids = flattenByDay(rows).flatMap((i) => (i.kind === 'txn' ? [i.key] : []));
  assert.deepEqual(ids, ['c', 'b', 'a']);
});

// Same-minute rows (a capture batch, recurring "00:00" rows) keep the order
// they came in, as the store merged them. Over 64 rows exercises the merge
// path of the engine's sort, not only its insertion sort.
check('flattenByDay: rows with the same date and time keep their input order', () => {
  const ids = (list: Expense[]) =>
    flattenByDay(list).flatMap((i) => (i.kind === 'txn' ? [i.key] : []));
  const rows = [
    txn('p', '2026-12-18', '09:00'),
    txn('q', '2026-12-18', '09:00'),
    txn('r', '2026-12-17', '10:00'),
    txn('s', '2026-12-18', '09:00'),
    txn('t', '2026-12-18', '12:00'),
  ];
  assert.deepEqual(ids(rows), ['t', 'p', 'q', 's', 'r']);
  assert.deepEqual(ids([...rows].reverse()), ['t', 's', 'q', 'p', 'r']);
  const many = Array.from({ length: 90 }, (_, i) =>
    txn(`m${i}`, '2026-12-18', i % 3 === 0 ? '00:00' : '08:15'),
  );
  const keys = many.map((r) => r.id);
  assert.deepEqual(ids(many), [
    ...keys.filter((_, i) => i % 3 !== 0),
    ...keys.filter((_, i) => i % 3 === 0),
  ]);
});

check('flattenByDay: day total counts expenses, not income', () => {
  const out = flattenByDay([
    txn('a', '2026-12-18', '09:00', 120),
    txn('b', '2026-12-18', '10:00', 5000, 'income'),
    txn('c', '2026-12-18', '11:00', 30),
    txn('d', '2026-12-17', '11:00', 900, 'income'),
  ]);
  const totals = out.flatMap((i) => (i.kind === 'day' ? [[i.date, i.dailyTotal]] : []));
  assert.deepEqual(totals, [
    ['2026-12-18', 150],
    ['2026-12-17', 0],
  ]);
});

let failed = 0;
for (const c of checks) {
  try {
    c.run();
    console.log(`✓ ${c.name}`);
  } catch (e) {
    failed += 1;
    console.error(`✗ ${c.name} — ${e instanceof Error ? e.message : String(e)}`);
  }
}

if (failed > 0) {
  console.error(`\n${failed} of ${checks.length} dates check(s) failed`);
  process.exit(1);
}
