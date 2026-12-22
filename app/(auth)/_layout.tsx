import { Redirect, Stack } from 'expo-router';

import { useAuth } from '@/lib/auth-context';
import { FLAGS } from '@/lib/featureFlags';

export default function AuthLayout() {
  const { user, initializing } = useAuth();

  // Sign-in is off for this release: the login route is unreachable.
  if (!FLAGS.enableSignIn) return <Redirect href="/dashboard" />;

  // Auth-state still loading — render nothing rather than flashing the login
  // screen for a frame.
  if (initializing) return null;

  // Already signed in → bounce out of the auth flow.
  if (user) return <Redirect href="/dashboard" />;

  return <Stack screenOptions={{ headerShown: false }} />;
}
