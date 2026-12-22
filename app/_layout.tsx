import {
  DMSerifDisplay_400Regular,
  useFonts as useSerifFonts,
} from '@expo-google-fonts/dm-serif-display';
import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
} from '@expo-google-fonts/inter';
import * as Notifications from 'expo-notifications';
import { router, Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { type ReactNode, useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/Button';
import { NookLoadingScreen } from '@/components/ui/NookLoadingScreen';
import { AuthProvider } from '@/lib/auth-context';
import { useDrainOnForeground } from '@/lib/notifications/useDrainOnForeground';
import { usePendingReminder } from '@/lib/notifications/usePendingReminder';
import { useStore } from '@/lib/store';
import { ThemeProvider, useTheme } from '@/lib/theme';

SplashScreen.preventAutoHideAsync().catch(() => {
  // best effort — splash will still hide automatically if this throws
});

export default function RootLayout() {
  const [fontsLoaded, fontError] = useSerifFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    DMSerifDisplay_400Regular,
  });

  useEffect(() => {
    if (fontsLoaded || fontError) {
      SplashScreen.hideAsync().catch(() => {});
    }
  }, [fontsLoaded, fontError]);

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
 */
function HydrationGate({ children }: { children: ReactNode }) {
  const { palette } = useTheme();
  const hydrated = useStore((s) => s.hydrated);
  const hydrate = useStore((s) => s.hydrate);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    setError(null);
    hydrate().catch((e: unknown) => {
      console.error('Store hydration failed:', e);
      setError(e instanceof Error ? e.message : String(e));
    });
  }, [hydrate]);

  useEffect(() => {
    load();
  }, [load]);

  if (error !== null) {
    return (
      <View style={[styles.errorRoot, { backgroundColor: palette.bg }]}>
        <Text style={[styles.errorTitle, { color: palette.ink }]}>
          {"Couldn't open your data"}
        </Text>
        <Text style={[styles.errorBody, { color: palette.inkMuted }]}>
          {error}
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
 * Mount-only effect host for the notification queue drain and the pending
 * review reminder. Lives inside HydrationGate so the store is guaranteed-ready
 * before we start inserting pending rows or counting them.
 */
function NotificationDrainer() {
  useDrainOnForeground();
  usePendingReminder();
  useNotificationRouting();
  return null;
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
      if (typeof route === 'string') {
        router.push(route as never);
      }
    };

    // Cold start: the tap that launched the app is retrievable after the fact.
    Notifications.getLastNotificationResponseAsync().then(go).catch(() => {});

    const sub = Notifications.addNotificationResponseReceivedListener(go);
    return () => sub.remove();
  }, []);
}
