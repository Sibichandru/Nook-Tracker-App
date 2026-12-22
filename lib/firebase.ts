/**
 * Firebase JS SDK initialization for Nook.
 *
 * The values below are the Web config from Firebase Console — they are NOT
 * secrets in the credentials sense (they ship in every Firebase web app) and
 * are safe to commit. Security comes from Firebase Auth rules and OAuth
 * client restrictions, not from hiding the API key.
 *
 * One prerequisite before this works at runtime:
 *   npx expo install @react-native-async-storage/async-storage
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { type FirebaseApp, getApp, getApps, initializeApp } from 'firebase/app';
import { type Auth, getAuth, initializeAuth } from 'firebase/auth';
// `getReactNativePersistence` is exported at runtime by firebase/auth but
// missing from the TypeScript types in firebase@12. Split-import + ts-ignore
// keeps type-check clean without disabling the runtime behavior.
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore -- runtime export present, types incomplete in firebase@12
import { getReactNativePersistence } from 'firebase/auth';

const firebaseConfig = {
  apiKey: 'AIzaSyCa-ZIuyiUWYyth0OW0qdMase9m3qg8Vw8',
  authDomain: 'quietshelf-a100c.firebaseapp.com',
  projectId: 'quietshelf-a100c',
  storageBucket: 'quietshelf-a100c.firebasestorage.app',
  messagingSenderId: '577438041705',
  appId: '1:577438041705:web:80501a376053ad408444f8',
};

const app: FirebaseApp = getApps().length ? getApp() : initializeApp(firebaseConfig);

// initializeAuth wires the AsyncStorage persistence layer so signed-in users
// remain signed in across app restarts. It throws if called more than once
// (e.g. on Fast Refresh) — the catch falls back to the existing instance.
let auth: Auth;
try {
  auth = initializeAuth(app, {
    persistence: getReactNativePersistence(AsyncStorage),
  });
} catch {
  auth = getAuth(app);
}

export { app, auth };
