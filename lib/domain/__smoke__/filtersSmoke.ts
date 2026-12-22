/**
 * Smoke tests for the filter-sheet helpers.
 *
 * Run: `npm run smoke:filters`
 *
 * A failure means the "Filters" chip shows the wrong state, or a custom date
 * range is applied half-set or reversed.
 */

import { strict as assert } from 'node:assert';

import {
  countSheetFilters,
  hasSheetFilters,
  isCustomRangeComplete,
  normalizeRange,
} from '../filters.ts';
import { emptyListKind } from '../txnList.ts';
import type { Expense, Filters } from '../../types.ts';

const base: Filters = {
  period: 'month',
  categoryIds: [],
  paymentMethods: [],
  tags: [],
};

const checks: { name: string; run: () => void }[] = [];
const check = (name: string, run: () => void) => checks.push({ name, run });

check('defaults have no sheet filters', () => {
  assert.equal(countSheetFilters(base), 0);
  assert.equal(hasSheetFilters(base), false);
});

check('each group counts once', () => {
  assert.equal(countSheetFilters({ ...base, categoryIds: ['a', 'b'] }), 1);
  assert.equal(countSheetFilters({ ...base, paymentMethods: ['upi'] }), 1);
  assert.equal(countSheetFilters({ ...base, tags: ['x', 'y'] }), 1);
  assert.equal(countSheetFilters({ ...base, minAmount: 0 }), 1);
  assert.equal(countSheetFilters({ ...base, minAmount: 5, maxAmount: 9 }), 1);
});

check('all groups together', () => {
  const f: Filters = {
    ...base,
    period: 'custom',
    startDate: '2026-10-01',
    endDate: '2026-10-31',
    categoryIds: ['a'],
    paymentMethods: ['cash'],
    minAmount: 1,
    tags: ['t'],
  };
  assert.equal(countSheetFilters(f), 5);
});

check('custom dates only count while custom is the active period', () => {
  const f: Filters = { ...base, period: 'custom', startDate: '2026-10-01' };
  assert.equal(countSheetFilters(f), 1);
  assert.equal(countSheetFilters(f, 'month'), 0);
  assert.equal(hasSheetFilters({ ...base, startDate: '2026-10-01' }), false);
});

check('custom range completeness', () => {
  assert.equal(isCustomRangeComplete({}), false);
  assert.equal(isCustomRangeComplete({ startDate: '2026-10-01' }), false);
  assert.equal(
    isCustomRangeComplete({ startDate: '2026-10-01', endDate: '2026-10-02' }),
    true,
  );
});

check('reversed range is swapped, others untouched', () => {
  assert.deepEqual(normalizeRange('2026-12-15', '2026-10-01'), {
    startDate: '2026-10-01',
    endDate: '2026-12-15',
  });
  assert.deepEqual(normalizeRange('2026-10-01', '2026-10-01'), {
    startDate: '2026-10-01',
    endDate: '2026-10-01',
  });
  assert.deepEqual(normalizeRange('2026-10-01', undefined), {
    startDate: '2026-10-01',
    endDate: undefined,
  });
});

check('empty list: filters first, then the period, then first run', () => {
  const confirmed = [{ status: 'confirmed' } as Expense];
  const pendingOnly = [{ status: 'pending' } as Expense];
  assert.equal(emptyListKind(confirmed, { ...base, minAmount: 5 }, 'month', null), 'filtered');
  assert.equal(emptyListKind([], base, 'month', 'food'), 'filtered');
  assert.equal(emptyListKind(confirmed, base, 'month', null), 'period');
  assert.equal(emptyListKind(pendingOnly, base, 'month', null), 'first-run');
  assert.equal(emptyListKind([], base, 'month', null), 'first-run');
  // A leftover custom date doesn't count once another period is active.
  const stale: Filters = { ...base, startDate: '2026-10-01' };
  assert.equal(emptyListKind(confirmed, stale, 'month', null), 'period');
  assert.equal(emptyListKind(confirmed, stale, 'custom', null), 'filtered');
});

let failed = 0;
for (const c of checks) {
  try {
    c.run();
    console.log(`ok   ${c.name}`);
  } catch (e) {
    failed += 1;
    console.log(`FAIL ${c.name}: ${(e as Error).message}`);
  }
}
if (failed > 0) process.exit(1);
console.log(`${checks.length} filters checks passed`);
