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
import { fmtDay, parseISODate, toISODate } from '../dates.ts';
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
