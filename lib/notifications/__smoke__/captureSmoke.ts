/**
 * Smoke tests for the capture queue bookkeeping.
 *
 * Run: `npm run smoke:capture`
 *
 * A failure means a drain could drop captures the native service appended
 * while the pass was running — treat it as data loss, not a fixture to adjust.
 */

import { strict as assert } from 'node:assert';

import { effectivePackages, SMS_PACKAGES } from '../allowlist.ts';
import { rejectRecord, remainingQueue } from '../queue.ts';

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
