/**
 * Notification source allowlist.
 *
 * Only notifications from these app packages are considered for parsing.
 * Everything else (promotional, system, spam) is dropped at the gate so the
 * parser never even sees it.
 *
 * This JS list is authoritative. `syncAllowlist` writes what the user has
 * consented to ({@link effectivePackages}) to `allowlist.json`, and the native
 * service re-reads that file with mtime invalidation — so **adding an app here
 * takes effect without a native rebuild**. The native service has no list of
 * its own: a missing, empty or unreadable file means it captures nothing.
 *
 * Coverage focus: Indian UPI apps, the major retail banks, a few card issuers,
 * and SMS — most Indian bank transaction alerts arrive as text messages rather
 * than as banking-app notifications.
 *
 * Adding a new app:
 *   1. Easiest: trigger a notification from it, then use the tap-to-add list on
 *      the notification diagnostics screen. No code change at all.
 *   2. To make it a built-in: add the exact package here (`adb shell pm list
 *      packages | grep <hint>`), and add fixtures to parserSmoke.ts for its
 *      typical wording. A paymentMap entry is optional — unknown packages fall
 *      back to 'bank', upgraded to 'card' when the body mentions a card.
 */

import type { Settings } from '@/lib/types';

export const ALLOWED_PACKAGES: ReadonlySet<string> = new Set([
  // UPI / wallets
  'com.phonepe.app',
  'com.google.android.apps.nbu.paisa.user', // Google Pay India
  'net.one97.paytm',
  'in.org.npci.upiapp', // BHIM
  'com.dreamplug.androidapp', // CRED (current package on Play Store)
  'com.cred.app', // CRED (legacy package; kept for safety)
  'com.amazon.mShop.android.shopping', // Amazon Pay notifications
  'com.naviapp', // Navi

  // Retail banks
  'com.csam.icici.bank.imobile',
  'com.snapwork.hdfc',
  'com.sbi.SBIFreedomPlus',
  'com.axis.mobile',
  'com.kotak.bank.android',
  'com.idfcfirstbank.optimus',

  // Card issuers
  'com.americanexpress.android.acctsvcs.in',
  'com.sbicard.epay',

  // SMS. Bank alerts in India are predominantly text messages, and the
  // notification for them is posted by the messaging app rather than the bank.
  // The parser still requires an amount and a debit/credit verb, so ordinary
  // texts are rejected — but note every SMS notification does transit the local
  // queue file on its way to that check.
  'com.google.android.apps.messaging',
]);

/**
 * Messaging apps that post SMS notifications. Captured only after the user's
 * separate SMS consent (`Settings.smsCaptureEnabled`), whether they arrive via
 * {@link ALLOWED_PACKAGES} or the user's own additions.
 */
// ponytail: hand-kept list of common SMS clients. An unlisted SMS app can still
// be added from "Apps seen" without the SMS consent; upgrade path: detect the
// default SMS app natively.
export const SMS_PACKAGES: ReadonlySet<string> = new Set([
  'com.google.android.apps.messaging', // Google Messages
  'com.samsung.android.messaging', // Samsung Messages
  'com.android.mms', // AOSP / stock Messaging
  'com.android.messaging', // AOSP Messaging
  'com.oneplus.mms', // OnePlus Messages
  'com.truecaller', // Truecaller
  'com.microsoft.android.smsorganizer', // Microsoft SMS Organizer
]);

/**
 * The packages the user has consented to capture: nothing while capture is
 * off; otherwise built-ins plus their additions, with SMS apps only under SMS
 * consent. Sorted and deduplicated so the written file is stable.
 */
export function effectivePackages(
  s: Pick<
    Settings,
    'notificationCaptureEnabled' | 'smsCaptureEnabled' | 'notificationPackages'
  >,
): string[] {
  if (!s.notificationCaptureEnabled) return [];
  const pkgs = new Set([...ALLOWED_PACKAGES, ...s.notificationPackages]);
  for (const sms of SMS_PACKAGES) {
    if (s.smsCaptureEnabled) pkgs.add(sms);
    else pkgs.delete(sms);
  }
  return [...pkgs].sort();
}

/**
 * Whether a package is captured. `extra` carries the user's own additions
 * (`Settings.notificationPackages`) and is passed in by the caller rather than
 * cached in module state — this file is imported by the node smoke runner and
 * must stay free of store/React/expo imports, and reading the list at the point
 * of use makes it impossible for it to go stale.
 */
export function isAllowedPackage(
  packageName: string,
  extra: readonly string[] = [],
): boolean {
  return ALLOWED_PACKAGES.has(packageName) || extra.includes(packageName);
}

/**
 * Normalizes and validates a user-supplied package name before it reaches
 * settings or `allowlist.json`. Returns null when unusable.
 *
 * Bad data here is not cosmetic: a malformed entry can make the JSON the native
 * service parses unusable, which silently stops all capture.
 */
export function normalizePackageName(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (!/^[a-zA-Z0-9._]+$/.test(trimmed)) return null;
  return trimmed;
}
