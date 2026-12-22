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

type CaptureFields = { date: string; time: string; amount: number };

/**
 * What makes a captured payment a duplicate: same date, same minute, same
 * amount. Amounts are finite numbers, so the string form matches exactly when
 * `===` does.
 */
export const captureKey = (c: CaptureFields): string =>
  `${c.date}|${c.time}|${c.amount}`;

/**
 * The rows one drain pass should insert, newest line first. A row is dropped
 * when a notification-sourced expense (any status: a rejected detection must
 * not come back) or an earlier line in the same pass has its
 * {@link captureKey}. Newest first: the queue is oldest-first, inserting line
 * by line left the later of two same-minute captures on top, and the store
 * keeps a batch's own order among rows with the same date and time.
 */
export function freshCaptures<T extends CaptureFields>(
  rows: T[],
  existing: readonly (CaptureFields & { source: string })[],
): T[] {
  const seen = new Set(
    existing.filter((e) => e.source === 'notification').map(captureKey),
  );
  const fresh: T[] = [];
  for (const r of rows) {
    const k = captureKey(r);
    if (seen.has(k)) continue;
    seen.add(k);
    fresh.push(r);
  }
  return fresh.reverse();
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
