/**
 * Smoke tests for account deletion flow and auth error messages.
 *
 * Run: `npm run smoke:auth`
 *
 * A failure means account deletion can skip re-authentication, clean up at the
 * wrong time, or show raw error text to the user.
 */

import { strict as assert } from 'node:assert';

import {
  authErrorMessage,
  runAccountDeletion,
  type DeletionDeps,
} from '../accountDeletion.ts';

const checks: { name: string; run: () => void | Promise<void> }[] = [];
const check = (name: string, run: () => void | Promise<void>) =>
  checks.push({ name, run });

const GENERIC = 'Something went wrong. Please try again.';
const coded = (code: string) => Object.assign(new Error('x'), { code });

function fake(opts: {
  deletes?: (Error | null)[];
  reauth?: boolean | Error;
  cleanupError?: Error;
} = {}) {
  const calls = { deleteUser: 0, reauthenticate: 0, cleanup: 0 };
  const deletes = opts.deletes ?? [null];
  const deps: DeletionDeps = {
    deleteUser: async () => {
      const err = deletes[calls.deleteUser++];
      if (err) throw err;
    },
    reauthenticate: async () => {
      calls.reauthenticate++;
      if (opts.reauth instanceof Error) throw opts.reauth;
      return opts.reauth ?? true;
    },
    cleanup: async () => {
      calls.cleanup++;
      if (opts.cleanupError) throw opts.cleanupError;
    },
  };
  return { deps, calls };
}

const recent = () => coded('auth/requires-recent-login');

check('happy path', async () => {
  const { deps, calls } = fake();
  assert.equal(await runAccountDeletion(deps), 'deleted');
  assert.deepEqual(calls, { deleteUser: 1, reauthenticate: 0, cleanup: 1 });
});

check('recent-login path re-authenticates then deletes', async () => {
  const { deps, calls } = fake({ deletes: [recent(), null] });
  assert.equal(await runAccountDeletion(deps), 'deleted');
  assert.deepEqual(calls, { deleteUser: 2, reauthenticate: 1, cleanup: 1 });
});

check('cancelled re-auth', async () => {
  const { deps, calls } = fake({ deletes: [recent()], reauth: false });
  assert.equal(await runAccountDeletion(deps), 'cancelled');
  assert.deepEqual(calls, { deleteUser: 1, reauthenticate: 1, cleanup: 0 });
});

check('second deleteUser failure propagates, no cleanup', async () => {
  const boom = coded('auth/network-request-failed');
  const { deps, calls } = fake({ deletes: [recent(), boom] });
  await assert.rejects(runAccountDeletion(deps), boom);
  assert.equal(calls.cleanup, 0);
});

check('unrelated deleteUser error propagates', async () => {
  const boom = new Error('boom');
  const { deps, calls } = fake({ deletes: [boom] });
  await assert.rejects(runAccountDeletion(deps), boom);
  assert.equal(calls.reauthenticate, 0);
  assert.equal(calls.cleanup, 0);
});

check('reauthenticate rejection propagates, no cleanup', async () => {
  const boom = coded('auth/user-mismatch');
  const { deps, calls } = fake({ deletes: [recent()], reauth: boom });
  await assert.rejects(runAccountDeletion(deps), boom);
  assert.equal(calls.cleanup, 0);
});

check('cleanup rejection is swallowed', async () => {
  const { deps, calls } = fake({ cleanupError: new Error('revoke failed') });
  assert.equal(await runAccountDeletion(deps), 'deleted');
  assert.equal(calls.cleanup, 1);
});

const messages: [string, unknown, string][] = [
  ['network (firebase)', coded('auth/network-request-failed'), 'No internet connection. Check your connection and try again.'],
  ['network (google 7)', coded('7'), 'No internet connection. Check your connection and try again.'],
  ['developer error', coded('10'), "Google sign-in isn't set up for this build yet."],
  ['play services', coded('PLAY_SERVICES_NOT_AVAILABLE'), 'Google Play services is missing or out of date on this phone.'],
  ['user mismatch', coded('auth/user-mismatch'), "That's a different Google account. Choose the one you're signed in with."],
  ['user disabled', coded('auth/user-disabled'), 'This account has been disabled.'],
  ['recent login', coded('auth/requires-recent-login'), "Please sign in again to confirm it's you."],
];
for (const [name, err, msg] of messages) {
  check(`message: ${name}`, () => assert.equal(authErrorMessage(err), msg));
}

check('message: raw detail never leaks', () =>
  assert.equal(authErrorMessage(new Error('secret internal detail')), GENERIC));
check('message: undefined', () => assert.equal(authErrorMessage(undefined), GENERIC));
check('message: plain string', () => assert.equal(authErrorMessage('oops'), GENERIC));
check('message: numeric code 10', () =>
  assert.equal(authErrorMessage({ code: 10 }), "Google sign-in isn't set up for this build yet."));
check('message: string code "10"', () =>
  assert.equal(authErrorMessage({ code: '10' }), "Google sign-in isn't set up for this build yet."));

let failed = 0;
for (const { name, run } of checks) {
  try {
    await run();
    console.log(`  ✓ ${name}`);
  } catch (e) {
    failed++;
    console.log(`  ✗ ${name}\n    ${(e as Error).message}`);
  }
}
console.log(`\n${checks.length - failed}/${checks.length} passed`);
if (failed) process.exit(1);
