/**
 * Auth glue between native Google Sign-In and Firebase Auth.
 *
 * Flow:
 *   1) GoogleSignin.signIn() opens the native account picker (Android) and
 *      returns a Google ID token.
 *   2) That token is converted into a Firebase credential and exchanged for a
 *      Firebase user via signInWithCredential().
 *   3) The Firebase auth state listener (see lib/auth-context.tsx) fires; the
 *      router redirects to /dashboard.
 *
 * Android needs an Android OAuth client (package name + signing SHA-1) in the
 * same Google project as the web client below. No google-services.json is used.
 */

import type { User } from "firebase/auth";

import { runAccountDeletion } from "./domain/accountDeletion.ts";

export { authErrorMessage } from "./domain/accountDeletion.ts";

// The sign-in SDKs and ./firebase are imported on first use, not here:
// importing this module (Settings and login do) must not load them at startup
// or initialise Firebase while sign-in is switched off.

const WEB_CLIENT_ID =
  "577438041705-o38g6lhjp0c3sphtl7ir5kbl2g6v1tqt.apps.googleusercontent.com";

let google:
  | Promise<typeof import("@react-native-google-signin/google-signin")>
  | undefined;

/**
 * Google Sign-In, configured on first use; every call below goes through it.
 * A failed load or configure is forgotten, so the next tap tries again.
 */
const loadGoogle = () =>
  (google ??= import("@react-native-google-signin/google-signin")
    .then((m) => {
      m.GoogleSignin.configure({ webClientId: WEB_CLIENT_ID });
      return m;
    })
    .catch((e: unknown) => {
      google = undefined;
      throw e;
    }));

const loadFirebase = () =>
  Promise.all([import("./firebase"), import("firebase/auth")]);

/**
 * Opens the native Google account picker and signs the user in to Firebase.
 *
 * @returns the Firebase user on success, or `null` if the user cancelled.
 * @throws on Play Services issues, network errors, or any non-cancel failure.
 */
export async function signInWithGoogle(): Promise<User | null> {
  const { GoogleSignin, statusCodes } = await loadGoogle();
  try {
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    const result = await GoogleSignin.signIn();

    if (result.type === "cancelled") return null;
    const idToken = result.data.idToken;
    if (!idToken) {
      throw new Error("Google Sign-In did not return an ID token.");
    }

    const [{ auth }, { GoogleAuthProvider, signInWithCredential }] =
      await loadFirebase();
    const credential = GoogleAuthProvider.credential(idToken);
    const userCredential = await signInWithCredential(auth, credential);
    return userCredential.user;
  } catch (e: unknown) {
    if ((e as { code?: string }).code === statusCodes.IN_PROGRESS) return null;
    // Drop the Google session so the next attempt shows the account picker
    // again instead of silently reusing the account that just failed.
    await GoogleSignin.signOut().catch(() => {});
    throw e;
  }
}

export async function signOutAll(): Promise<void> {
  const [{ auth }, { signOut: firebaseSignOut }] = await loadFirebase();
  await firebaseSignOut(auth);
  try {
    const { GoogleSignin } = await loadGoogle();
    await GoogleSignin.signOut();
  } catch {
    // Google session may not exist (e.g. user never signed in via Google
    // on this install). Safe to swallow.
  }
}

/**
 * Permanently deletes the Firebase account (Play Store requirement). Asks for a
 * fresh Google sign-in if Firebase says the login is too old.
 */
export async function deleteAccount(): Promise<"deleted" | "cancelled"> {
  const [
    { auth },
    {
      GoogleAuthProvider,
      deleteUser,
      reauthenticateWithCredential,
      signOut: firebaseSignOut,
    },
  ] = await loadFirebase();
  const user = auth.currentUser;
  if (!user) throw new Error("Not signed in.");
  const { GoogleSignin } = await loadGoogle();
  return runAccountDeletion({
    deleteUser: () => deleteUser(user),
    reauthenticate: async () => {
      await GoogleSignin.hasPlayServices();
      // Without this Android reuses the last Google account with no picker, so
      // a user who once chose the wrong account could never choose the right one.
      await GoogleSignin.signOut().catch(() => {});
      const result = await GoogleSignin.signIn();
      if (result.type === "cancelled") return false;
      const idToken = result.data.idToken;
      if (!idToken) throw new Error("Google Sign-In did not return an ID token.");
      await reauthenticateWithCredential(
        user,
        GoogleAuthProvider.credential(idToken),
      );
      return true;
    },
    cleanup: async () => {
      for (const step of [
        () => GoogleSignin.revokeAccess(),
        () => GoogleSignin.signOut(),
        () => firebaseSignOut(auth),
      ]) {
        try {
          await step();
        } catch {
          // keep going: each step is independent
        }
      }
    },
  });
}
