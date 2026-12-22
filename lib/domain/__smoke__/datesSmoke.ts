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
import { fmtDate, fmtDay, fmtTime, parseISODate, toISODate } from '../dates.ts';
import { avgDayCount, monthSpendByCategory } from '../spend.ts';
import { previousRange, rangeFor } from '../periods.ts';
import { emptyDraft } from '../transactionDraft.ts';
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
