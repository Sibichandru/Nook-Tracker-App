/**
 * Writes what the user has consented to capture ({@link effectivePackages}) to
 * the native service's allowlist file. The Kotlin side picks up changes by
 * mtime on the next notification — no rebuild needed when packages change.
 * While capture is off this writes `[]`, which is what stops the native
 * service reading or writing anything.
 *
 * Called on every foreground (from {@link useDrainOnForeground}), after every
 * capture change in Settings and the app picker, and from the dev screen.
 *
 * Idempotent: if the file already contains the same packages we'd write,
 * skip the write so the mtime doesn't change unnecessarily (the native side
 * uses mtime to decide whether to reparse).
 */

import * as FileSystem from 'expo-file-system/legacy';
import { Platform } from 'react-native';

import { getAllowlistPath } from 'nook-notification-listener';

import { useStore } from '@/lib/store';

import { effectivePackages } from './allowlist';

export type SyncAllowlistResult =
  | { status: 'noop'; reason: 'unsupported-platform' | 'no-native-path' | 'already-current' }
  | { status: 'written'; count: number };

export async function syncAllowlist(): Promise<SyncAllowlistResult> {
  if (Platform.OS !== 'android') {
    return { status: 'noop', reason: 'unsupported-platform' };
  }
  const path = getAllowlistPath();
  if (!path) {
    return { status: 'noop', reason: 'no-native-path' };
  }
  const uri = path.startsWith('file://') ? path : `file://${path}`;

  let existing: string | null = null;
  try {
    const info = await FileSystem.getInfoAsync(uri);
    if (info.exists) {
      existing = await FileSystem.readAsStringAsync(uri, {
        encoding: FileSystem.EncodingType.UTF8,
      });
    }
  } catch {
    // Read failures fall through to the write so a corrupt file gets
    // repaired automatically.
  }

  // Read from the store at call time rather than taken as a parameter, so
  // every caller (including the foreground drain, whose effect doesn't re-run
  // when the list changes) always writes the current consent. Read after the
  // awaits above, so when two syncs overlap the last write is the latest
  // consent, never an older one. Sorted, so the comparison is stable.
  // ponytail: relies on the native file calls running in the order they were
  // made; chain the syncs on one promise if that ever stops holding.
  const packages = effectivePackages(useStore.getState().settings);
  const next = JSON.stringify(packages);
  if (existing === next) {
    return { status: 'noop', reason: 'already-current' };
  }

  await FileSystem.writeAsStringAsync(uri, next, {
    encoding: FileSystem.EncodingType.UTF8,
  });
  return { status: 'written', count: packages.length };
}
