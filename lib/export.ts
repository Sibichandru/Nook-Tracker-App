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

/** Cache subfolder that holds only files written for the share sheet. */
const sharedDir = (): string | null =>
  FileSystem.cacheDirectory
    ? `${FileSystem.cacheDirectory}tuckaway-shared/`
    : null;

/** Copies left in the document directory by earlier builds, under all three app names. */
const LEGACY_SHARED_FILE =
  /^(tuckaway|alcove|nook)-(export-.*\.csv|notification-diagnostics\.txt)$/;

/**
 * Deletes every file written for sharing: the shared folder in the cache, and
 * old export/diagnostics copies in the document directory (matched by name;
 * nothing else there is touched). Not deleted right after sharing because the
 * receiving app may still be reading the file. Idempotent; never rejects.
 */
export function clearSharedFiles(): Promise<void> {
  const shared = sharedDir();
  const docs = FileSystem.documentDirectory;
  return Promise.all([
    shared ? FileSystem.deleteAsync(shared, { idempotent: true }) : null,
    docs
      ? FileSystem.readDirectoryAsync(docs).then((names) =>
          Promise.all(
            names
              .filter((n) => LEGACY_SHARED_FILE.test(n))
              .map((n) => FileSystem.deleteAsync(docs + n, { idempotent: true })),
          ),
        )
      : null,
  ]).then(
    () => {},
    () => {},
  );
}

/**
 * Writes `contents` as the only file in the shared folder (earlier shared
 * copies are cleared first) and returns its URI.
 */
export async function writeSharedFile(
  filename: string,
  contents: string,
): Promise<string> {
  const dir = sharedDir();
  if (!dir) {
    throw new Error('No cache directory available on this platform.');
  }
  await clearSharedFiles();
  await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
  const uri = dir + filename;
  await FileSystem.writeAsStringAsync(uri, contents, {
    encoding: FileSystem.EncodingType.UTF8,
  });
  return uri;
}

/**
 * Serializes `expenses` to a CSV in the shared folder. Returns the file URI +
 * suggested filename for sharing.
 */
export async function writeExpensesCSV(
  expenses: Expense[],
  categoriesById: Map<string, Category>,
): Promise<ExportResult> {
  const filename = `tuckaway-export-${toISODate(new Date())}.csv`;
  const uri = await writeSharedFile(
    filename,
    expensesToCSV(expenses, categoriesById),
  );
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
 * Convenience wrapper for the Settings screen: write + share in one call.
 * The file stays in the shared folder until the next export or diagnostics
 * report, or the next app start ({@link clearSharedFiles}).
 */
export async function exportAndShareExpenses(
  expenses: Expense[],
  categoriesById: Map<string, Category>,
): Promise<ExportResult> {
  const result = await writeExpensesCSV(expenses, categoriesById);
  await shareFile(result.uri, result.filename);
  return result;
}
