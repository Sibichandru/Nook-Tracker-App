/**
 * Reads the JSONL queue the native notification listener (iter 33) writes to,
 * parses each line through {@link parseNotification}, and inserts a `pending`
 * expense row for every successful parse. Only after the pass succeeds does it
 * remove the lines it read from the queue; a failed pass leaves the file as is
 * so the next foreground retries it.
 *
 * Wired to AppState foreground transitions in `app/_layout.tsx`, plus exposed
 * to the dev screen for manual verification.
 *
 * Dedupe: skips notifications whose (source, date, time, amount) match an
 * existing expense — same physical second + same rupee value is effectively
 * impossible to collide on legitimately.
 */

import * as FileSystem from 'expo-file-system/legacy';
import { Platform } from 'react-native';

import { getQueuePath } from 'nook-notification-listener';

import { useStore } from '@/lib/store';
import type { Expense } from '@/lib/types';

import { effectivePackages, SMS_PACKAGES } from './allowlist';
import {
  type NotificationPayload,
  parseNotification,
} from './parser';
import { freshCaptures, rejectRecord, remainingQueue } from './queue';

const UTF8 = { encoding: FileSystem.EncodingType.UTF8 };

export type DrainResult = {
  /** Pending rows inserted into the DB this pass. */
  inserted: number;
  /** Parseable lines that were dropped as duplicates of existing rows. */
  skipped: number;
  /** Lines that failed to JSON-parse or didn't satisfy the parser. */
  invalid: number;
};

const EMPTY_RESULT: DrainResult = { inserted: 0, skipped: 0, invalid: 0 };

/**
 * One {@link rejectRecord} per rejected line (reason and package, never the
 * text) so "captured but not parsed" is distinguishable from "never
 * captured". Without it the queue is truncated and the evidence is gone: the
 * only symptom is an empty pending tray, which looks identical to a dead
 * listener.
 */
export const REJECTS_FILENAME = 'drain-rejects.jsonl';

/** Keep the reject file small — it's a debugging aid, not an archive. */
const MAX_REJECT_LINES = 50;

export function getRejectsUri(): string | null {
  const dir = FileSystem.documentDirectory;
  return dir ? `${dir}${REJECTS_FILENAME}` : null;
}

/**
 * Overwrites the reject file with this pass's failures. Overwrite rather than
 * append: the user's question is always "why did the payment I just made not
 * show up", so the most recent pass is the only one that matters.
 *
 * Writes even when there are no rejects, so a clean pass clears stale failures
 * instead of leaving the diagnostics screen accusing a bank that now parses
 * fine. Only called when a pass actually had lines to process — a foreground
 * with an empty queue returns earlier and leaves the last real result intact.
 */
async function writeRejects(lines: string[]): Promise<void> {
  const uri = getRejectsUri();
  // Capture switched off mid-pass: don't recreate the file Settings cleared.
  if (!uri || !useStore.getState().settings.notificationCaptureEnabled) return;
  try {
    await FileSystem.writeAsStringAsync(
      uri,
      lines.slice(0, MAX_REJECT_LINES).join('\n'),
      { encoding: FileSystem.EncodingType.UTF8 },
    );
  } catch {
    // Diagnostics are best-effort — never fail a drain over them.
  }
}

function isNotificationPayload(v: unknown): v is NotificationPayload {
  if (typeof v !== 'object' || v === null) return false;
  const o = v as Record<string, unknown>;
  return (
    typeof o.packageName === 'string' &&
    typeof o.title === 'string' &&
    typeof o.body === 'string' &&
    typeof o.postTime === 'number'
  );
}

/**
 * Reads the queue file, processes any captured notifications into pending
 * expenses, then removes exactly the lines it read. Safe to call repeatedly —
 * a no-op when the file is missing, empty, or the platform doesn't expose a
 * queue path. The pass inserts its rows in one transaction: if that fails it
 * rolls back, the file is left untouched and the error propagates, so the
 * retry starts clean. If a later step throws after the insert committed, the
 * retry skips those rows as duplicates.
 *
 * Lines the native service appends mid-pass survive: the file is re-read
 * after processing and only the prefix we processed is cut
 * ({@link remainingQueue}).
 */
export async function drainNotificationQueue(): Promise<DrainResult> {
  if (Platform.OS !== 'android') return EMPTY_RESULT;

  const path = getQueuePath();
  if (!path) return EMPTY_RESULT;

  const fileUri = path.startsWith('file://') ? path : `file://${path}`;

  const info = await FileSystem.getInfoAsync(fileUri);
  if (!info.exists || info.size === 0) return EMPTY_RESULT;

  const contents = await FileSystem.readAsStringAsync(fileUri, UTF8);

  const lines = contents.split('\n').filter((l) => l.trim().length > 0);
  if (lines.length === 0) return EMPTY_RESULT;

  const result: DrainResult = { inserted: 0, skipped: 0, invalid: 0 };
  const rejects: string[] = [];
  const captured: Omit<Expense, 'id' | 'createdAt' | 'updatedAt'>[] = [];

  const { insertExpenses, settings } = useStore.getState();
  // Same list syncAllowlist wrote to allowlist.json for the native service; if
  // they didn't match, a notification would be captured natively and then
  // silently dropped by the parser.
  const extraPackages = effectivePackages(settings);

  for (const line of lines) {
    let payload: unknown;
    try {
      payload = JSON.parse(line);
    } catch {
      result.invalid += 1;
      rejects.push(rejectRecord('json_parse', line));
      continue;
    }
    if (!isNotificationPayload(payload)) {
      result.invalid += 1;
      rejects.push(rejectRecord('bad_shape', line));
      continue;
    }
    // Queued before SMS was turned off (or by an older allowlist): drop it
    // unread. The parser alone would accept Google Messages as a built-in.
    // Not a reject — nothing went wrong — and the queue cut below removes it.
    if (!settings.smsCaptureEnabled && SMS_PACKAGES.has(payload.packageName)) {
      continue;
    }
    const parsed = parseNotification(payload, extraPackages);
    if (!parsed) {
      // The common case: capture worked, the parser's amount/verb heuristics
      // didn't match this bank's wording. The record names the app, which is
      // enough to go and reproduce it; the text itself is not kept.
      result.invalid += 1;
      rejects.push(rejectRecord('unparsed', line));
      continue;
    }

    // Compose the full raw notification text as the note so the user has the
    // exact wording the parser saw. Useful when the heuristics miss a
    // merchant or misclassify income vs expense — they can fix the row
    // confidently because the source text is right there.
    const note = payload.title
      ? `${payload.title}\n${payload.body}`
      : payload.body;

    captured.push({
      amount: parsed.amount,
      type: parsed.type,
      categoryId: 'uncategorized',
      merchant: parsed.merchant,
      paymentMethod: parsed.paymentMethod,
      note,
      tags: [],
      date: parsed.date,
      time: parsed.time,
      source: 'notification',
      status: 'pending',
      recurringId: null,
    });
  }

  // Capture switched off while the file was being read: insert nothing and
  // leave the queue to Settings, which clears it. Nothing below awaits before
  // the insert, so this and the store read are current at insert time.
  // ponytail: the insert itself can wait a few ms behind a queued recurring
  // run; move this check into the queued transaction if that ever matters.
  if (!useStore.getState().settings.notificationCaptureEnabled) return result;
  // One transaction and one state update for the whole pass.
  const fresh = freshCaptures(captured, useStore.getState().expenses);
  result.skipped = captured.length - fresh.length;
  await insertExpenses(fresh);
  result.inserted = fresh.length;

  await writeRejects(rejects);

  // ponytail: a line appended between this re-read and the write is still
  // lost (a few ms instead of the whole pass); closing that needs a native
  // rename-and-drain handoff.
  const current = await FileSystem.readAsStringAsync(fileUri, UTF8);
  // Capture switched off mid-pass: Settings has cleared (or is clearing) the
  // queue, and writing it back would recreate it. Read now, after the last
  // await. If the clear failed instead, the file stays whole and the next pass
  // drops what this one inserted as duplicates.
  if (!useStore.getState().settings.notificationCaptureEnabled) return result;
  await FileSystem.writeAsStringAsync(
    fileUri,
    remainingQueue(contents, current),
    UTF8,
  );

  return result;
}

/**
 * Deletes the capture queue and the rejects file. Called when the user turns
 * capture off, so nothing captured under the old choice is kept. (Turning
 * only SMS off doesn't call this: the drain discards queued SMS lines unread.)
 * Missing files are fine; any other failure propagates to the caller.
 */
export async function clearCaptureFiles(): Promise<void> {
  if (Platform.OS !== 'android') return;
  const path = getQueuePath();
  const uris = [
    path ? (path.startsWith('file://') ? path : `file://${path}`) : null,
    getRejectsUri(),
  ];
  for (const uri of uris) {
    if (uri) await FileSystem.deleteAsync(uri, { idempotent: true });
  }
}
