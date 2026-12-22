import { Redirect, router, Stack } from 'expo-router';
import { useEffect, useRef } from 'react';

import { useAuth } from '@/lib/auth-context';
import { FLAGS } from '@/lib/featureFlags';

export default function AuthLayout() {
  const { user, initializing } = useAuth();

  const signedIn = !!user;
  const left = useRef(false);

  // Signed in: pop back to where login was opened from (Settings) so no second
  // dashboard is stacked; with no history (right after onboarding) replace.
  useEffect(() => {
    if (!signedIn) left.current = false;
    if (!FLAGS.enableSignIn || initializing || !signedIn || left.current) return;
    left.current = true;
    if (router.canGoBack()) router.back();
    else router.replace('/dashboard');
  }, [initializing, signedIn]);

  // Sign-in is off for this release: the login route is unreachable.
  if (!FLAGS.enableSignIn) return <Redirect href="/dashboard" />;

  // Auth-state still loading — render nothing rather than flashing the login
  // screen for a frame.
  if (initializing) return null;

  // Already signed in → bounce out of the auth flow.
  if (signedIn) return null;

  return <Stack screenOptions={{ headerShown: false }} />;
}
