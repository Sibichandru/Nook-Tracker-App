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

check('dedupeImport: a hidden rejected row never swallows an imported row', () => {
  const noMerchant = row({ merchant: null });
  const rejected = { ...noMerchant, source: 'notification' as const, status: 'rejected' as const };
  assert.deepEqual(dedupeImport([noMerchant], [rejected]), {
    fresh: [noMerchant],
    skipped: 0,
  });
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

const cat = (id: string, name: string, custom = false) => ({
  id, name, icon: 'tag', color: '#000', custom,
}) as unknown as import('../../types.ts').Category;

const roundTrip = (rows: ImportedExpense[], cats = new Map<string, never>()) =>
  expensesFromCSV(expensesToCSV(rows as unknown as Expense[], cats), []);

check('csv: leading and trailing spaces in merchant and note survive a round trip', () => {
  const back = roundTrip([row({ merchant: '  Cafe  ', note: ' two spaces ' })]).valid[0];
  assert.equal(back.merchant, '  Cafe  ');
  assert.equal(back.note, ' two spaces ');
});

check('csv: a tag containing | survives, and older unescaped tag lists still import', () => {
  assert.deepEqual(roundTrip([row({ tags: ['a|b', 'c\\d', 'e'] })]).valid[0].tags, ['a|b', 'c\\d', 'e']);
  const old = 'date,amount,tags\n2026-12-01,5,food|trip\n';
  assert.deepEqual(expensesFromCSV(old, []).valid[0].tags, ['food', 'trip']);
});

check('csv: duplicate category names resolve to the built-in, else the first', () => {
  const custom = cat('c1', 'Food', true);
  const builtin = cat('b1', 'food');
  const csv = 'date,amount,category\n2026-12-01,5,Food\n';
  assert.equal(expensesFromCSV(csv, [custom, builtin]).valid[0].categoryId, 'b1');
  assert.equal(expensesFromCSV(csv, [cat('c1', 'Food', true), cat('c2', 'Food', true)]).valid[0].categoryId, 'c1');
});

check('csv: impossible dates are rejected with a row error', () => {
  const csv = 'date,amount\n2026-13-45,5\n2026-02-30,5\n2026-02-28,5\n';
  const r = expensesFromCSV(csv, []);
  assert.equal(r.valid.length, 1);
  assert.deepEqual(r.invalid.map((e) => e.row), [2, 3]);
  assert.match(r.invalid[0].reason, /Invalid date "2026-13-45"/);
});

check('csv: amounts round to 2 decimals; zero, negative and non-numeric are still rejected', () => {
  const csv = 'date,amount\n2026-12-01,12.345\n2026-12-01,0\n2026-12-01,-3\n2026-12-01,abc\n';
  const r = expensesFromCSV(csv, []);
  assert.deepEqual(r.valid.map((v) => v.amount), [12.35]);
  assert.deepEqual(r.invalid.map((e) => e.row), [3, 4, 5]);
});

check('csv: error row numbers match file lines despite blank lines and multi-line cells', () => {
  const csv = '\ndate,amount,note\n\n2026-12-01,5,"a\nb"\n\n2026-12-01,bad,x\n';
  const r = expensesFromCSV(csv, []);
  assert.equal(r.valid.length, 1);
  assert.deepEqual(r.invalid.map((e) => e.row), [7]);
});

check('csv: export then import returns the same data for awkward values', () => {
  const awkward = [
    '  lead', 'trail  ', 'two\nlines', 'say "hi"', 'a,b', '🙂 café', '=SUM(A1)', '+1', '-x',
    '@me', "'quoted", '\tTab', 'x|y', 'back\\slash', 'a\r\nb', '"', ',', '',
  ];
  const rows: ImportedExpense[] = awkward.map((v, i) =>
    row({
      type: i % 2 ? 'income' : 'expense',
      amount: 10 + i + 0.25,
      merchant: v || null,
      note: v || null,
      tags: v.trim() ? [v.trim(), 'plain'] : [],
      time: '10:00',
    }),
  );
  rows.push(
    row({ tags: ['end\\', 'next'] }),
    row({ tags: ['a\\|b'] }),
    row({ tags: ['\\'] }),
    row({ tags: ['|'] }),
    row({ tags: ['x\\\\|y'] }),
  );
  const back = roundTrip(rows);
  assert.deepEqual(back.invalid, []);
  assert.deepEqual(back.valid, rows.map((r) => ({ ...r, categoryId: 'uncategorized' })));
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
