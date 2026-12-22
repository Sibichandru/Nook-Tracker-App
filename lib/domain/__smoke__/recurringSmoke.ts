/**
 * Smoke tests for the recurring-expense occurrence engine.
 *
 * Run: `npm run smoke:recurring`
 *
 * Dates are plain `YYYY-MM-DD` strings parsed as UTC midnight, then walked
 * with date-fns' local-time calendar math (matching `recurring.ts` itself).
 * That round-trips correctly for any timezone at or ahead of UTC; this repo
 * develops/runs its smoke suite in IST (UTC+5:30), so fixtures assume that.
 *
 * A failure here means a recurring rule generates on the wrong date — treat
 * it as a real regression, not a fixture to adjust.
 */

import { strict as assert } from 'node:assert';

import {
  computeOccurrences,
  describeFrequency,
  resumeCursor,
} from '../recurring.ts';
import type { RecurringExpense } from '../../types.ts';

const checks: { name: string; run: () => void }[] = [];
const check = (name: string, run: () => void) => checks.push({ name, run });

let seq = 0;
const rule = (overrides: Partial<RecurringExpense>): RecurringExpense => {
  seq += 1;
  return {
    id: `rule-${seq}`,
    amount: 100,
    type: 'expense',
    categoryId: 'cat-1',
    merchant: 'Test',
    paymentMethod: 'upi',
    note: null,
    frequency: 'monthly',
    intervalCount: 1,
    byMonthDay: null,
    byWeekDays: [],
    startDate: '2026-01-01',
    nextOccurrence: '2026-01-01',
    lastGenerated: null,
    active: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
};

// ── daily ────────────────────────────────────────────────────────────────

check('daily: one occurrence per day up to asOf', () => {
  const r = rule({ frequency: 'daily', startDate: '2026-01-01' });
  const occ = computeOccurrences(r, new Date('2026-01-04'));
  assert.deepEqual(occ, [
    '2026-01-01',
    '2026-01-02',
    '2026-01-03',
    '2026-01-04',
  ]);
});

check('daily: cursor resumes from lastGenerated without repeats', () => {
  const r = rule({
    frequency: 'daily',
    startDate: '2026-01-01',
    lastGenerated: '2026-01-03',
  });
  const occ = computeOccurrences(r, new Date('2026-01-05'));
  assert.deepEqual(occ, ['2026-01-04', '2026-01-05']);
});

// ── weekly ───────────────────────────────────────────────────────────────

check('weekly: multiple weekdays per week, every week', () => {
  // 2026-01-05 is a Monday.
  const r = rule({
    frequency: 'weekly',
    intervalCount: 1,
    byWeekDays: [1, 4], // Mon, Thu
    startDate: '2026-01-05',
  });
  const occ = computeOccurrences(r, new Date('2026-01-15'));
  assert.deepEqual(occ, [
    '2026-01-05',
    '2026-01-08',
    '2026-01-12',
    '2026-01-15',
  ]);
});

check('weekly: "every N weeks" skips the weeks in between', () => {
  // 2026-01-06 is a Tuesday.
  const r = rule({
    frequency: 'weekly',
    intervalCount: 2,
    byWeekDays: [2], // Tue
    startDate: '2026-01-06',
  });
  const occ = computeOccurrences(r, new Date('2026-02-03'));
  assert.deepEqual(occ, ['2026-01-06', '2026-01-20', '2026-02-03']);
});

check('weekly: no byWeekDays falls back to startDate weekday (legacy rows)', () => {
  const r = rule({
    frequency: 'weekly',
    intervalCount: 1,
    byWeekDays: [],
    startDate: '2026-01-05',
  });
  const occ = computeOccurrences(r, new Date('2026-01-05'));
  assert.deepEqual(occ, ['2026-01-05']);
});

// ── monthly ──────────────────────────────────────────────────────────────

check('monthly: byMonthDay clamps to the shorter month then recovers', () => {
  const r = rule({
    frequency: 'monthly',
    intervalCount: 1,
    byMonthDay: 31,
    startDate: '2026-01-31',
  });
  const occ = computeOccurrences(r, new Date('2026-04-30'));
  assert.deepEqual(occ, [
    '2026-01-31',
    '2026-02-28', // clamped — Feb 2026 has 28 days
    '2026-03-31', // recovers once the month is long enough again
    '2026-04-30', // clamped — Apr has 30 days
  ]);
});

check('monthly: "every 3rd month on the 2nd"', () => {
  const r = rule({
    frequency: 'monthly',
    intervalCount: 3,
    byMonthDay: 2,
    startDate: '2026-01-02',
  });
  const occ = computeOccurrences(r, new Date('2026-10-02'));
  assert.deepEqual(occ, [
    '2026-01-02',
    '2026-04-02',
    '2026-07-02',
    '2026-10-02',
  ]);
});

check('monthly: first occurrence snaps to byMonthDay, not the creation day', () => {
  // Created on the 3rd for "every month on the 31st" — the first occurrence
  // must be the 31st (clamped to the month's last day), not the 3rd.
  const r = rule({
    frequency: 'monthly',
    intervalCount: 1,
    byMonthDay: 31,
    startDate: '2026-11-03',
  });
  const occ = computeOccurrences(r, new Date('2026-11-30'));
  assert.deepEqual(occ, ['2026-11-30']);
});

check('monthly: first occurrence rolls to next month if the target day already passed', () => {
  // Created on the 3rd for "every month on the 2nd" — the 2nd already
  // passed this month, so the first occurrence is next month's 2nd.
  const r = rule({
    frequency: 'monthly',
    intervalCount: 1,
    byMonthDay: 2,
    startDate: '2026-11-03',
  });
  const occ = computeOccurrences(r, new Date('2026-12-02'));
  assert.deepEqual(occ, ['2026-12-02']);
});

check('monthly: no byMonthDay falls back to startDate day (legacy rows)', () => {
  const r = rule({
    frequency: 'monthly',
    intervalCount: 1,
    byMonthDay: null,
    startDate: '2026-03-15',
  });
  const occ = computeOccurrences(r, new Date('2026-03-15'));
  assert.deepEqual(occ, ['2026-03-15']);
});

// ── general ──────────────────────────────────────────────────────────────

check('inactive rules produce no occurrences', () => {
  const r = rule({ frequency: 'daily', active: false });
  assert.deepEqual(computeOccurrences(r, new Date('2026-06-01')), []);
});

// ── describeFrequency ────────────────────────────────────────────────────

check('describeFrequency: daily', () => {
  assert.equal(describeFrequency(rule({ frequency: 'daily' })), 'Every day');
});

check('describeFrequency: weekly, single and multiple weekdays', () => {
  assert.equal(
    describeFrequency(
      rule({ frequency: 'weekly', intervalCount: 1, byWeekDays: [2] }),
    ),
    'Every week on Tue',
  );
  assert.equal(
    describeFrequency(
      rule({ frequency: 'weekly', intervalCount: 1, byWeekDays: [4, 1] }),
    ),
    'Every week on Mon, Thu',
  );
  assert.equal(
    describeFrequency(
      rule({
        frequency: 'weekly',
        intervalCount: 3,
        byWeekDays: [],
        startDate: '2026-01-06', // Tuesday
      }),
    ),
    'Every 3 weeks on Tue',
  );
});

check('describeFrequency: monthly, with and without interval', () => {
  assert.equal(
    describeFrequency(
      rule({ frequency: 'monthly', intervalCount: 1, byMonthDay: 2 }),
    ),
    'Every month on the 2nd',
  );
  assert.equal(
    describeFrequency(
      rule({ frequency: 'monthly', intervalCount: 3, byMonthDay: 2 }),
    ),
    'Every 3 months on the 2nd',
  );
  assert.equal(
    describeFrequency(
      rule({
        frequency: 'monthly',
        byMonthDay: null,
        startDate: '2026-01-21',
      }),
    ),
    'Every month on the 21st',
  );
});

// ── resumeCursor ─────────────────────────────────────────────────────────

check('resumeCursor: daily resumes from yesterday, so only today generates', () => {
  const r = rule({
    frequency: 'daily',
    startDate: '2026-01-01',
    lastGenerated: '2026-01-05',
  });
  assert.equal(resumeCursor(r, new Date('2026-02-10')), '2026-02-09');
  assert.deepEqual(
    computeOccurrences({ ...r, lastGenerated: '2026-02-09' }, new Date('2026-02-10')),
    ['2026-02-10'],
  );
});

check('resumeCursor: monthly lands on the last occurrence before today', () => {
  // Paused rule: resumeCursor must look past `active: false`.
  const r = rule({
    frequency: 'monthly',
    byMonthDay: 25,
    lastGenerated: '2026-01-25',
    active: false,
  });
  assert.equal(resumeCursor(r, new Date('2026-03-18')), '2026-02-25');
});

check('resumeCursor: a pause longer than one guard pass (366 days)', () => {
  const r = rule({
    frequency: 'daily',
    startDate: '2025-01-01',
    lastGenerated: '2025-01-01',
  });
  assert.equal(resumeCursor(r, new Date('2026-06-01')), '2026-05-31');
});

check('resumeCursor: start in the future and never generated stays null', () => {
  const r = rule({
    frequency: 'daily',
    startDate: '2026-12-01',
    lastGenerated: null,
    active: false,
  });
  assert.equal(resumeCursor(r, new Date('2026-06-01')), null);
});

// ── runner ───────────────────────────────────────────────────────────────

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
  console.error(`\n${failed} of ${checks.length} recurring check(s) failed`);
  process.exit(1);
}
