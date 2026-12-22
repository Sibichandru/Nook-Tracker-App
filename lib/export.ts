// expo-file-system v19 (SDK 54) renamed the top-level API. The legacy entry
// point exposes the familiar cacheDirectory / writeAsStringAsync /
// EncodingType surface used here.
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';

import { expensesToCSV } from './domain/csv';
import { toISODate } from './domain/dates.ts';
import type { Category, Expense } from './types';

export type ExportResult = {
  uri: string;
  filename: string;
};

/**
 * Serializes `expenses` to a CSV and writes it to the app's cache directory.
 * Returns the file URI + suggested filename for sharing.
 */
export async function writeExpensesCSV(
  expenses: Expense[],
  categoriesById: Map<string, Category>,
): Promise<ExportResult> {
  const csv = expensesToCSV(expenses, categoriesById);
  const date = toISODate(new Date());
  const filename = `tuckaway-export-${date}.csv`;
  const dir = FileSystem.cacheDirectory;
  if (!dir) {
    throw new Error('No cache directory available on this platform.');
  }
  const uri = dir + filename;
  await FileSystem.writeAsStringAsync(uri, csv, {
    encoding: FileSystem.EncodingType.UTF8,
  });
  return { uri, filename };
}

/**
 * Opens the system share sheet for a previously-written file.
 * No-op (throws) on platforms without sharing support (e.g. web).
 */
export async function shareFile(uri: string, filename: string): Promise<void> {
  const isAvailable = await Sharing.isAvailableAsync();
  if (!isAvailable) {
    throw new Error('Sharing is not available on this device.');
  }
  await Sharing.shareAsync(uri, {
    mimeType: 'text/csv',
    dialogTitle: 'Export Tuckaway expenses',
    UTI: 'public.comma-separated-values-text',
  });
}

/**
 * Deletes a shared file once the share sheet has returned. Never rejects, so
 * a failed delete can't turn a finished share into an error.
 */
export function deleteSharedCopy(uri: string): Promise<void> {
  return FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => {});
}

/**
 * Convenience wrapper for the Settings screen: write + share in one call. The
 * file holds notes, which can hold notification text, so it is deleted when
 * the share sheet returns: shared, cancelled or failed.
 */
export async function exportAndShareExpenses(
  expenses: Expense[],
  categoriesById: Map<string, Category>,
): Promise<ExportResult> {
  const result = await writeExpensesCSV(expenses, categoriesById);
  return shareFile(result.uri, result.filename)
    .then(() => result)
    .finally(() => deleteSharedCopy(result.uri));
}
