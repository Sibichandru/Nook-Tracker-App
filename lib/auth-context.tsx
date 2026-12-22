import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  type ReactNode,
  createContext,
  useContext,
  useEffect,
  useState,
} from 'react';

import { configureGoogleSignIn } from './auth';
import { FLAGS } from './featureFlags';

type AuthContextValue = {
  user: User | null;
  initializing: boolean;
};

const AuthContext = createContext<AuthContextValue>({
  user: null,
  initializing: true,
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [initializing, setInitializing] = useState<boolean>(FLAGS.enableSignIn);

  useEffect(() => {
    if (!FLAGS.enableSignIn) return;
    configureGoogleSignIn();

    // Loaded on demand: with sign-in off, nothing ever evaluates ./firebase, so
    // the app never initialises Firebase.
    let cancelled = false;
    let unsubscribe = () => {};
    import('./firebase')
      .then(({ auth }) => {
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
