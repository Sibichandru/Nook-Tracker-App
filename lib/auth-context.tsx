import type { User } from 'firebase/auth';
import {
  type ReactNode,
  createContext,
  useContext,
  useEffect,
  useState,
} from 'react';

import { FLAGS } from './featureFlags';

type AuthContextValue = {
  user: User | null;
  initializing: boolean;
};

const AuthContext = createContext<AuthContextValue>({
  user: null,
  initializing: true,
});

// Loaded on demand: with sign-in off, nothing ever evaluates ./firebase or the
// Firebase auth SDK, and with it on they load once this mounts. Kept out
// of the component so the React Compiler can compile it (and so keep the
// context value stable between renders).
const loadAuth = () => Promise.all([import('./firebase'), import('firebase/auth')]);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [initializing, setInitializing] = useState<boolean>(FLAGS.enableSignIn);

  useEffect(() => {
    if (!FLAGS.enableSignIn) return;

    let cancelled = false;
    let unsubscribe = () => {};
    loadAuth()
      .then(([{ auth }, { onAuthStateChanged }]) => {
        if (cancelled) return;
        unsubscribe = onAuthStateChanged(auth, (next) => {
          setUser(next);
          setInitializing(false);
        });
      })
      // Don't leave the app on the loader if Firebase fails to start.
      .catch(() => setInitializing(false));
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  return (
    <AuthContext.Provider value={{ user, initializing }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  return useContext(AuthContext);
}
