import { Redirect } from 'expo-router';

import { NookLoadingScreen } from '@/components/ui/NookLoadingScreen';
import { useStore } from '@/lib/store';

export default function Index() {
  const hydrated = useStore((s) => s.hydrated);
  const onboarded = useStore((s) => s.settings.onboarded);

  // Sign-in is optional, so a returning user never waits on auth or lands on
  // the login screen at cold start.
  if (!hydrated) {
    return <NookLoadingScreen />;
  }

  // First-run users go through onboarding.
  if (!onboarded) {
    return <Redirect href={'/onboarding' as never} />;
  }

  return <Redirect href="/dashboard" />;
}
