/**
 * Pure bookkeeping for the capture queue file. No Expo/React imports: the
 * capture smoke loads this under plain node.
 */

import { normalizePackageName } from './allowlist.ts';

/**
 * What should stay in the queue after a drain that processed `read`, given
 * the file now holds `current`. The native service only appends, so when
 * `current` still starts with what we read, the tail is new captures that
 * arrived mid-drain. Anything else means the file was replaced under us:
 * keep it whole rather than guess.
 */
export function remainingQueue(read: string, current: string): string {
  return current.startsWith(read) ? current.slice(read.length) : current;
}

/**
 * One line of the rejects file: why a queued line was dropped and which app
 * posted it — never the notification text. The rejects file is shareable in
 * diagnostics and the consent copy promises non-transaction text is not kept.
 */
export function rejectRecord(reason: string, line: string): string {
  let pkg: string | null = null;
  try {
    const v: unknown = JSON.parse(line);
    const raw = (v as { packageName?: unknown } | null)?.packageName;
    // Validated so a malformed line can't smuggle text in as a "package".
    if (typeof raw === 'string') pkg = normalizePackageName(raw);
  } catch {
    // Unreadable line: there is no package to report.
  }
  return `reason=${reason} pkg=${pkg ?? 'unknown'}`;
}
