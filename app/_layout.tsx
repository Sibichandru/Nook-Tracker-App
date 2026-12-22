// Deep imports: the package roots require every weight's font file, and the
// bundler would ship them all.
import { DMSerifDisplay_400Regular } from '@expo-google-fonts/dm-serif-display/400Regular';
import { useFonts } from '@expo-google-fonts/dm-serif-display/useFonts';
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold';
import * as Notifications from 'expo-notifications';
import { router, Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { type ReactNode, useCallback, useEffect, useState } from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/Button';
import { NookLoadingScreen } from '@/components/ui/NookLoadingScreen';
import { AuthProvider } from '@/lib/auth-context';
import { msUntilNextMidnight } from '@/lib/domain/midnight';
import { clearSharedFiles } from '@/lib/export';
import { useDrainOnForeground } from '@/lib/notifications/useDrainOnForeground';
import { usePendingReminder } from '@/lib/notifications/usePendingReminder';
import { useStore } from '@/lib/store';
import { ThemeProvider, useTheme } from '@/lib/theme';

SplashScreen.preventAutoHideAsync().catch(() => {
  // best effort — splash will still hide automatically if this throws
});

// Start reading the database now, so it overlaps font loading. hydrate() runs
// once: HydrationGate awaits this same run and reports its error, or starts a
// fresh one if this one has already failed. Only the error's name is logged
// here: a message could quote stored data.
useStore
  .getState()
  .hydrate()
  .catch((e: unknown) => {
    console.error(
      'Store hydration failed at startup:',
      e instanceof Error ? e.name : typeof e,
    );
  });

/** How long the splash waits for the data before the loader takes over. */
const SPLASH_MAX_WAIT_MS = 1500;

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    DMSerifDisplay_400Regular,
  });

  // The splash stays up until HydrationGate hides it.
  if (!fontsLoaded && !fontError) {
    return null;
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ThemeProvider>
          <HydrationGate>
            <AuthProvider>
              <NotificationDrainer />
              <Stack screenOptions={{ headerShown: false }} />
            </AuthProvider>
          </HydrationGate>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

/**
 * Blocks render until the local store has loaded data from SQLite. Lives here
 * (rather than in lib/store) so it can use the theme palette for the splash
 * placeholder. If loading fails it says so and offers a retry, instead of
 * leaving the user on the loader forever.
 *
 * Mounts once the fonts are ready and hides the splash when the data is in
 * (or failed), so the splash goes straight to the app. On a slow load it
 * hides after SPLASH_MAX_WAIT_MS and the loader shows instead.
 */
function HydrationGate({ children }: { children: ReactNode }) {
  const { palette } = useTheme();
  const hydrated = useStore((s) => s.hydrated);
  const hydrate = useStore((s) => s.hydrate);
  const [error, setError] = useState(false);

  const load = useCallback(() => {
    setError(false);
    hydrate().catch((e: unknown) => {
      // Name only, as at module scope: a message could quote stored data.
      console.error('Store hydration failed:', e instanceof Error ? e.name : typeof e);
      setError(true);
    });
  }, [hydrate]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const hide = () => SplashScreen.hideAsync().catch(() => {});
    if (hydrated || error) {
      hide();
      return;
    }
    const timer = setTimeout(hide, SPLASH_MAX_WAIT_MS);
    return () => clearTimeout(timer);
  }, [hydrated, error]);

  if (error) {
    return (
      <View style={[styles.errorRoot, { backgroundColor: palette.bg }]}>
        <Text style={[styles.errorTitle, { color: palette.ink }]}>
          {"Couldn't open your data"}
        </Text>
        <Text style={[styles.errorBody, { color: palette.inkMuted }]}>
          Something went wrong while loading it. Please try again.
        </Text>
        <Button label="Try again" onPress={load} />
      </View>
    );
  }
  if (!hydrated) {
    return <NookLoadingScreen />;
  }
  return <>{children}</>;
}

const styles = StyleSheet.create({
  errorRoot: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    padding: 32,
  },
  errorTitle: { fontFamily: 'DMSerifDisplay_400Regular', fontSize: 22 },
  errorBody: { fontFamily: 'Inter_400Regular', fontSize: 13, textAlign: 'center' },
});

/**
 * Mount-only effect host for the notification queue drain, the pending
 * review reminder and post-start cleanup. Lives inside HydrationGate so the
 * store is guaranteed-ready before we start inserting pending rows or
 * counting them.
 */
function NotificationDrainer() {
  useDrainOnForeground();
  usePendingReminder();
  useNotificationRouting();
  useNewDayOnForeground();
  useClearSharedFilesOnStart();
  return null;
}

/**
 * Once per app start, after hydration and after the first frame: delete the
 * export and diagnostics copies left from the last share.
 */
let sharedFilesCleared = false;
function useClearSharedFilesOnStart() {
  useEffect(() => {
    if (sharedFilesCleared || !useStore.getState().hydrated) return;
    sharedFilesCleared = true;
    void clearSharedFiles();
  }, []);
}

/**
 * Android keeps the process alive for days, so hydrate's date and recurring
 * catch-up go stale. On each return to the foreground, and at each local
 * midnight while the app stays open: move `ui.today` on if the day has changed
 * (the dashboard's period follows it) and run the recurring engine, which only
 * inserts what's due and queues behind any other transaction (the drain starts
 * on the same 'active' event).
 */
function useNewDayOnForeground() {
  useEffect(() => {
    const refresh = () => {
      const store = useStore.getState();
      // This only mounts after hydrate; the check keeps it a no-op otherwise,
      // since the engine must not run from cursors hydrate hasn't loaded.
      if (!store.hydrated) return;
      store.refreshToday();
      store.runRecurringEngine().catch((e: unknown) => {
        console.error(
          'Recurring run failed:',
          e instanceof Error ? e.name : typeof e,
        );
      });
    };

    // A timer that fires a little early finds the same day, does nothing and
    // re-arms for the few milliseconds left.
    let midnight: ReturnType<typeof setTimeout>;
    const atMidnight = () => {
      refresh();
      midnight = setTimeout(atMidnight, msUntilNextMidnight(new Date()));
    };
    midnight = setTimeout(atMidnight, msUntilNextMidnight(new Date()));

    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => {
      sub.remove();
      clearTimeout(midnight);
    };
  }, []);
}

/**
 * Sends the user to the dashboard when they tap the reminder, since that's
 * where the pending tray lives. Handles both a cold start from the notification
 * and a tap while the app is already running.
 */
function useNotificationRouting() {
  useEffect(() => {
    const go = (response: Notifications.NotificationResponse | null) => {
      const route = response?.notification.request.content.data?.route;
      if (typeof route !== 'string') return;
      // Before onboarding is done, dismissTo would replace the onboarding
      // screen with the dashboard.
      if (!useStore.getState().settings.onboarded) return;
      // dismissTo, not push or navigate: both add a second dashboard when it's
      // already in the stack under Settings. dismissTo goes back to it, and
      // stays put when it's already showing.
      router.dismissTo(route as never);
      // Handled: a later remount must not route again.
      Notifications.clearLastNotificationResponse();
    };

    // Cold start: the tap that launched the app is retrievable after the fact.
    // Read a tick later, as the async API did: the Stack registers with the
    // navigation container in its own effect, which runs after this one, and
    // routing before that throws.
    Promise.resolve()
      .then(() => go(Notifications.getLastNotificationResponse()))
      .catch(() => {});

    const sub = Notifications.addNotificationResponseReceivedListener(go);
    return () => sub.remove();
  }, []);
}
