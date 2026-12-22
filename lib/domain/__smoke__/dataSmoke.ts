/**
 * Smoke tests for CSV import de-duplication.
 *
 * Run: `npm run smoke:data`
 *
 * A failure means re-importing a CSV duplicates rows already in the app, or
 * drops rows that are genuinely new.
 */

import { strict as assert } from 'node:assert';

import { monthSpend } from '../charts.ts';
import {
  dedupeImport,
  expensesFromCSV,
  expensesToCSV,
  type ImportedExpense,
} from '../csv.ts';
import { sanitizeAmountText } from '../currency.ts';
import type { Expense } from '../../types.ts';

const checks: { name: string; run: () => void }[] = [];
const check = (name: string, run: () => void) => checks.push({ name, run });

const row = (overrides: Partial<ImportedExpense> = {}): ImportedExpense => ({
  amount: 250,
  type: 'expense',
  categoryId: 'cat-1',
  merchant: 'Cafe',
  paymentMethod: 'upi',
  note: null,
  tags: [],
  date: '2026-12-01',
  time: '09:30',
  source: 'manual',
  status: 'confirmed',
  recurringId: null,
  ...overrides,
});

const r1 = row();
const r2 = row({ date: '2026-12-02', merchant: 'Grocer' });

check('dedupeImport: nothing existing keeps every row', () => {
  assert.deepEqual(dedupeImport([r1], []), { fresh: [r1], skipped: 0 });
});

check('dedupeImport: a row already in the app is skipped', () => {
  assert.deepEqual(dedupeImport([r1, r2], [{ ...r1 }]), {
    fresh: [r2],
    skipped: 1,
  });
});

check('dedupeImport: in-file twins are both kept', () => {
  assert.deepEqual(dedupeImport([r1, r1], []), { fresh: [r1, r1], skipped: 0 });
});

check('dedupeImport: one existing row absorbs only one in-file twin', () => {
  assert.deepEqual(dedupeImport([r1, r1], [{ ...r1 }]), {
    fresh: [r1],
    skipped: 1,
  });
});

check('dedupeImport: null merchants match each other', () => {
  const noMerchant = row({ merchant: null });
  assert.equal(dedupeImport([noMerchant], [{ ...noMerchant }]).skipped, 1);
});

check('csv: text a spreadsheet would run as a formula is neutralised on export and restored on import', () => {
  const e = row({ merchant: '=1+1', note: '@SUM(A1)', tags: ['-x'] }) as unknown as Expense;
  const csv = expensesToCSV([e], new Map());
  const cells = csv.split('\n')[1].split(',');
  assert.equal(cells[6], "'=1+1");
  assert.equal(cells[8], "'@SUM(A1)");
  assert.equal(cells[9], "'-x");
  const back = expensesFromCSV(csv, []).valid[0];
  assert.equal(back.merchant, '=1+1');
  assert.equal(back.note, '@SUM(A1)');
  assert.deepEqual(back.tags, ['-x']);
});

check('csv: text starting with a carriage return or an apostrophe survives a round trip', () => {
  const e = row({ merchant: "'=kept", note: '\rline two, with comma' }) as unknown as Expense;
  const rows = expensesFromCSV(expensesToCSV([e], new Map()), []).valid;
  assert.equal(rows.length, 1);
  assert.equal(rows[0].merchant, "'=kept");
  assert.equal(rows[0].note, '\rline two, with comma');
});

check('sanitizeAmountText: keeps digits, one dot, 2 decimals, 8 integer digits', () => {
  const cases: [string, string][] = [
    ['12.50', '12.50'],
    ['12.', '12.'],
    ['1,250.50', '1250.50'],
    ['₹99', '99'],
    ['1.2.3', '1.23'],
    ['12.345', '12.34'],
    ['abc', ''],
    ['1234567890123', '12345678'],
  ];
  for (const [input, want] of cases) {
    assert.equal(sanitizeAmountText(input), want, input);
  }
});

check('monthSpend: sums only this month\'s expenses, not income or other months', () => {
  const mk = (date: string, amount: number, type: 'expense' | 'income') =>
    row({ date, amount, type }) as unknown as Expense;
  const ref = new Date(2026, 11, 18, 14, 0);
  assert.equal(
    monthSpend(
      [
        mk('2026-12-01', 100, 'expense'),
        mk('2026-12-31', 50, 'expense'),
        mk('2026-11-30', 999, 'expense'),
        mk('2026-12-05', 700, 'income'),
      ],
      ref,
    ),
    150,
  );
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
  console.error(`\n${failed} of ${checks.length} data check(s) failed`);
  process.exit(1);
}
