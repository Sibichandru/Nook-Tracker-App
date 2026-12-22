/** Account deletion flow and auth error copy. Pure: no platform imports. */

export type DeletionDeps = {
  /** Deletes the signed-in Firebase user. */
  deleteUser: () => Promise<void>;
  /** Fresh Google sign-in + Firebase re-authentication. Resolves false if the user cancelled the picker. */
  reauthenticate: () => Promise<boolean>;
  /** Revokes the Google grant and signs out locally. Best effort. */
  cleanup: () => Promise<void>;
};

// google-signin Android rejects with String(ApiException status code); these are
// Google CommonStatusCodes. DEVELOPER_ERROR: RNGoogleSigninModule.java:169.
const GOOGLE_DEVELOPER_ERROR = '10';
// CommonStatusCodes.NETWORK_ERROR (7) from Google Play services; not in the package source.
const GOOGLE_NETWORK_ERROR = '7';
// Native constant, RNGoogleSigninModule.java:56 (also statusCodes.PLAY_SERVICES_NOT_AVAILABLE).
const GOOGLE_PLAY_SERVICES_NOT_AVAILABLE = 'PLAY_SERVICES_NOT_AVAILABLE';

export function errorCode(e: unknown): string | undefined {
  const code = (e as { code?: unknown } | null | undefined)?.code;
  if (typeof code === 'string') return code;
  if (typeof code === 'number') return String(code);
  return undefined;
}

export async function runAccountDeletion(
  deps: DeletionDeps,
): Promise<'deleted' | 'cancelled'> {
  try {
    await deps.deleteUser();
  } catch (e) {
    if (errorCode(e) !== 'auth/requires-recent-login') throw e;
    if (!(await deps.reauthenticate())) return 'cancelled';
    await deps.deleteUser();
  }
  try {
    await deps.cleanup();
  } catch {
    // best effort: the account is already gone
  }
  return 'deleted';
}

export function authErrorMessage(e: unknown): string {
  switch (errorCode(e)) {
    case 'auth/network-request-failed':
    case GOOGLE_NETWORK_ERROR:
      return 'No internet connection. Check your connection and try again.';
    case GOOGLE_DEVELOPER_ERROR:
      return "Google sign-in isn't set up for this build yet.";
    case GOOGLE_PLAY_SERVICES_NOT_AVAILABLE:
      return 'Google Play services is missing or out of date on this phone.';
    case 'auth/user-mismatch':
      return "That's a different Google account. Choose the one you're signed in with.";
    case 'auth/user-disabled':
      return 'This account has been disabled.';
    case 'auth/requires-recent-login':
      return "Please sign in again to confirm it's you.";
    default:
      return 'Something went wrong. Please try again.';
  }
}
