/**
 * Smoke tests for the capture queue bookkeeping.
 *
 * Run: `npm run smoke:capture`
 *
 * A failure means a drain could drop captures the native service appended
 * while the pass was running — treat it as data loss, not a fixture to adjust.
 */

import { strict as assert } from 'node:assert';

import { withNewRows } from '../../domain/expenseOrder.ts';
import { msUntilNextMidnight } from '../../domain/midnight.ts';

import { effectivePackages, SMS_PACKAGES } from '../allowlist.ts';
import { describeListenerHealth, summarizeListenerLog } from '../health.ts';
import { parseNotification } from '../parser.ts';
import {
  captureKey,
  freshCaptures,
  rejectRecord,
  remainingQueue,
} from '../queue.ts';

const checks: { name: string; run: () => void }[] = [];
const check = (name: string, run: () => void) => checks.push({ name, run });

check('remainingQueue: everything read was processed', () => {
  assert.equal(remainingQueue('a\nb\n', 'a\nb\n'), '');
});

check('remainingQueue: lines appended mid-drain survive', () => {
  assert.equal(remainingQueue('a\nb\n', 'a\nb\nc\n'), 'c\n');
});

check('remainingQueue: file replaced mid-drain is kept as is', () => {
  assert.equal(remainingQueue('a\nb\n', 'x\n'), 'x\n');
});

check('remainingQueue: empty stays empty', () => {
  assert.equal(remainingQueue('', ''), '');
});

// ── consent gating ───────────────────────────────────────────────────────
// What the native listener is told to capture. A failure here means capture
// runs past what the user agreed to — treat it as a privacy bug.

const base = {
  notificationCaptureEnabled: true,
  smsCaptureEnabled: false,
  notificationPackages: [] as string[],
};

check('effectivePackages: capture off captures nothing', () => {
  assert.deepEqual(
    effectivePackages({ ...base, notificationCaptureEnabled: false }),
    [],
  );
});

check('effectivePackages: built-in apps are captured', () => {
  assert.ok(effectivePackages(base).includes('com.phonepe.app'));
});

check('effectivePackages: SMS stays out without SMS consent', () => {
  const pkgs = effectivePackages(base);
  for (const sms of SMS_PACKAGES) assert.ok(!pkgs.includes(sms), sms);
});

check('effectivePackages: SMS consent adds every SMS app', () => {
  const pkgs = effectivePackages({ ...base, smsCaptureEnabled: true });
  for (const sms of SMS_PACKAGES) assert.ok(pkgs.includes(sms), sms);
});

check('SMS_PACKAGES: seven common SMS apps', () => {
  assert.equal(SMS_PACKAGES.size, 7);
});

check('effectivePackages: SMS off drops mms and truecaller even if added', () => {
  const pkgs = effectivePackages({
    ...base,
    notificationPackages: ['com.android.mms', 'com.truecaller'],
  });
  assert.ok(!pkgs.includes('com.android.mms'));
  assert.ok(!pkgs.includes('com.truecaller'));
});

check('effectivePackages: SMS on includes all seven', () => {
  const pkgs = effectivePackages({ ...base, smsCaptureEnabled: true });
  for (const p of [
    'com.google.android.apps.messaging',
    'com.samsung.android.messaging',
    'com.android.mms',
    'com.android.messaging',
    'com.oneplus.mms',
    'com.truecaller',
    'com.microsoft.android.smsorganizer',
  ]) assert.ok(pkgs.includes(p), p);
});

check('effectivePackages: a user-added SMS app is no back door', () => {
  const pkgs = effectivePackages({
    ...base,
    notificationPackages: ['com.google.android.apps.messaging', 'com.foo.bank'],
  });
  assert.ok(pkgs.includes('com.foo.bank'));
  assert.ok(!pkgs.includes('com.google.android.apps.messaging'));
});

check('effectivePackages: sorted, no duplicates', () => {
  for (const s of [base, { ...base, notificationPackages: ['com.phonepe.app'] }]) {
    const pkgs = effectivePackages(s);
    assert.deepEqual(pkgs, [...new Set(pkgs)].sort());
  }
});

// ── reject records ───────────────────────────────────────────────────────
// The rejects file is shareable. A failure here means notification text can
// leave the phone in a diagnostics report.

check('rejectRecord: keeps reason and package, drops the text', () => {
  assert.equal(
    rejectRecord(
      'unparsed',
      '{"packageName":"com.x","title":"T","body":"secret 1234","postTime":1}',
    ),
    'reason=unparsed pkg=com.x',
  );
});

check('rejectRecord: unreadable line has no package', () => {
  assert.equal(rejectRecord('json_parse', 'not json'), 'reason=json_parse pkg=unknown');
});

// ── duplicate captures ───────────────────────────────────────────────────
// A failure here means a drain pass inserts the same payment twice, or drops
// a genuinely new one.

const cap = (time: string, amount: number, merchant = 'Shop') => ({
  date: '2026-12-01',
  time,
  amount,
  merchant,
});
const stored = (
  source: string,
  status: string,
  c: { date: string; time: string; amount: number },
) => ({ ...c, source, status });

check('captureKey: date, minute and amount; nothing else', () => {
  const a = cap('09:30', 250, 'Cafe');
  const b = cap('09:30', 250, 'Grocer');
  assert.equal(captureKey(a), '2026-12-01|09:30|250');
  assert.equal(captureKey(a), captureKey(b));
  assert.notEqual(captureKey(a), captureKey(cap('09:31', 250)));
  assert.notEqual(captureKey(a), captureKey(cap('09:30', 250.5)));
});

check('freshCaptures: a row already in the store is skipped', () => {
  const a = cap('09:30', 250);
  const b = cap('09:31', 99);
  assert.deepEqual(
    freshCaptures([a, b], [stored('notification', 'pending', a)]),
    [b],
  );
});

check('freshCaptures: duplicates inside one batch are dropped, first line kept', () => {
  const first = cap('09:30', 250, 'First');
  const twin = cap('09:30', 250, 'Twin');
  const fresh = freshCaptures([first, twin], []);
  assert.equal(fresh.length, 1);
  assert.equal(fresh[0], first);
});

check('freshCaptures: only notification rows count, rejected ones too', () => {
  const a = cap('09:30', 250);
  assert.deepEqual(freshCaptures([a], [stored('manual', 'confirmed', a)]), [a]);
  assert.deepEqual(freshCaptures([a], [stored('notification', 'rejected', a)]), []);
});

check('freshCaptures: newest line first, as per-line inserts left the store', () => {
  // The queue is oldest-first. The store puts a batch ahead of rows with the
  // same date and time, so the batch must arrive newest-first for same-minute
  // captures to stay newest-on-top.
  const a = cap('09:00', 1);
  const b = cap('09:01', 2);
  const c = cap('09:01', 3);
  assert.deepEqual(freshCaptures([a, b, c], []), [c, b, a]);
});

check('withNewRows: a batch lands newest-first, ahead of same-minute rows', () => {
  // What the store does with the drain's batch. A failure means captures show
  // out of order, or below an older row from the same minute.
  const row = (id: string, date: string, time: string) => ({ id, date, time });
  const existing = [
    row('x', '2026-12-02', '08:00'),
    row('y', '2026-12-01', '09:01'),
    row('z', '2026-12-01', '08:00'),
  ];
  const batch = [
    row('d', '2026-12-03', '07:00'),
    row('c', '2026-12-01', '09:01'),
    row('b', '2026-12-01', '09:01'),
    row('a', '2026-12-01', '09:00'),
  ];
  assert.deepEqual(
    withNewRows(batch, existing).map((r) => r.id),
    ['d', 'x', 'c', 'b', 'y', 'a', 'z'],
  );
});

// ── new day while the app is open ────────────────────────────────────────
// A failure here means the dashboard keeps showing yesterday after midnight.

check('msUntilNextMidnight: counts to local midnight, across a year end', () => {
  assert.equal(msUntilNextMidnight(new Date(2026, 11, 22, 23, 59, 59, 500)), 500);
  assert.equal(msUntilNextMidnight(new Date(2026, 11, 31, 12)), 12 * 3_600_000);
  assert.equal(msUntilNextMidnight(new Date(2026, 11, 22)), 24 * 3_600_000);
});

check('msUntilNextMidnight: a 23-hour DST day', () => {
  const tz = process.env.TZ;
  process.env.TZ = 'America/Los_Angeles';
  try {
    // Clocks go forward on 8 March 2026 there.
    assert.equal(msUntilNextMidnight(new Date(2026, 2, 8)), 23 * 3_600_000);
  } finally {
    if (tz === undefined) delete process.env.TZ;
    else process.env.TZ = tz;
  }
});

// ── amounts ──────────────────────────────────────────────────────────────
// A failure here means a pending row carries the wrong amount, or a real
// payment is never captured.

const amountOf = (body: string) =>
  parseNotification({ packageName: 'com.phonepe.app', title: '', body, postTime: 0 })
    ?.amount ?? null;

for (const [body, amount] of [
  ['Cars24: payment of Rs 5,000 debited', 5000],
  ['Your 2 orders 3 items, Rs 499 paid', 499],
  ['Delivered in 2 hours 30 mins. Paid Rs 120', 120],
  ['Rs  450 debited', 450],
  ['₹1,234.50 debited', 1234.5],
  ['INR 99 spent', 99],
  ['Rs.75 paid', 75],
  ['rs 10 debited', 10],
] as const) {
  check(`parser amount: "${body}" → ${amount}`, () => {
    assert.equal(amountOf(body), amount);
  });
}

// ── queue-full count ─────────────────────────────────────────────────────
// A failure here means the Capture screen hides lost captures, or keeps
// warning after capture has recovered.

check('summarizeListenerLog: counts queue_full drops since the last capture', () => {
  const log = [
    '2026-12-01T09:00:00.000Z POSTED pkg=a decision=dropped reason=queue_full',
    '2026-12-01T10:00:00.000Z POSTED pkg=a decision=accepted',
    '2026-12-01T11:00:00.000Z POSTED pkg=a decision=dropped reason=queue_full',
    '2026-12-01T12:00:00.000Z POSTED pkg=b decision=dropped reason=queue_full',
  ].join('\n');
  assert.equal(summarizeListenerLog(log).queueFullSkipped, 2);
  assert.equal(summarizeListenerLog('').queueFullSkipped, 0);
});

check('describeListenerHealth: an impossible timestamp does not throw', () => {
  const log = '2026-13-45T09:00:00.000Z POSTED pkg=a decision=accepted';
  assert.match(describeListenerHealth(summarizeListenerLog(log)), /earlier/);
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
  console.error(`\n${failed} of ${checks.length} capture check(s) failed`);
  process.exit(1);
}
