import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { router } from 'expo-router';
import { type ReactNode } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  ACCOUNT_DELETION_URL,
  PRIVACY_POLICY_URL,
  SUPPORT_EMAIL,
} from '@/constants/links';
import { NOTIFICATION_SETUP_DISMISS_KEY } from '@/components/dashboard/NotificationAccessSetup';
import { AccentSwatchRow } from '@/components/settings/AccentSwatchRow';
import { CategoryManager } from '@/components/settings/CategoryManager';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { PIcon } from '@/components/ui/PIcon';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Toggle } from '@/components/ui/Toggle';
import { authErrorMessage, deleteAccount, signOutAll } from '@/lib/auth';
import { useAuth } from '@/lib/auth-context';
import { exportAndShareExpenses } from '@/lib/export';
import { FLAGS } from '@/lib/featureFlags';
import { pickAndParseCSV } from '@/lib/import';
import {
  confirmCaptureConsent,
  confirmSmsConsent,
} from '@/lib/notifications/consent';
import { clearCaptureFiles } from '@/lib/notifications/drain';
import {
  cancelPendingReminder,
  ensureReminderChannel,
  REMINDER_DELAY_HOURS,
  requestReminderPermission,
} from '@/lib/notifications/reminder';
import { syncAllowlist } from '@/lib/notifications/syncAllowlist';
import { useStore } from '@/lib/store';
import {
  type AccentKey,
  type Palette,
  type Scheme,
  useTheme,
} from '@/lib/theme';
import type { Density, Settings } from '@/lib/types';
import { useBusy } from '@/lib/useBusy';

const plural = (n: number, one: string, many: string) =>
  `${n} ${n === 1 ? one : many}`;

export default function SettingsScreen() {
  const { palette, scheme, accentKey, setScheme, setAccent } = useTheme();
  const styles = makeStyles(palette);
  const { user } = useAuth();
  const settings = useStore((s) => s.settings);
  const updateSettings = useStore((s) => s.updateSettings);
  const categories = useStore((s) => s.categories);

  const importExpenses = useStore((s) => s.importExpenses);
  const [deleting, runBusy] = useBusy();
  const [importing, runImport] = useBusy();

  const showSaveError = () =>
    Alert.alert('Could not save', 'That change was not saved. Please try again.');

  const saveSettings = (patch: Partial<Settings>) => {
    updateSettings(patch).catch(showSaveError);
  };

  const handleExport = async () => {
    try {
      const categoriesById = new Map(categories.map((c) => [c.id, c]));
      // Default export = confirmed rows only. Pending detections aren't user
      // expenses yet; rejected rows are soft-deleted noise. Iter 35 will add
      // toggles for including either.
      const exportable = useStore
        .getState()
        .expenses.filter((e) => e.status === 'confirmed');
      if (exportable.length === 0) {
        Alert.alert('Nothing to export yet', 'Add a transaction first.');
        return;
      }
      await exportAndShareExpenses(exportable, categoriesById);
    } catch {
      Alert.alert('Could not export', 'Something went wrong. Please try again.');
    }
  };

  const importFlow = async () => {
    let picked;
    try {
      picked = await pickAndParseCSV(categories);
    } catch {
      Alert.alert(
        'Could not read file',
        'Choose a CSV file exported from Tuckaway.',
      );
      return;
    }
    if (picked.kind === 'cancelled') return;
    const { result, filename } = picked;
    const skippedCount = result.invalid.length;
    if (result.valid.length === 0) {
      Alert.alert(
        'Nothing to import',
        `No usable transactions found in ${filename}. Use a file exported from Tuckaway.`,
      );
      return;
    }
    const skipped = skippedCount
      ? `\n\n${plural(skippedCount, 'row is', 'rows are')} unreadable and will be skipped (${
          skippedCount === 1 ? 'row' : 'rows'
        } ${result.invalid
          .slice(0, 3)
          .map((e) => e.row)
          .join(', ')}${skippedCount > 3 ? ' and others' : ''}).`
      : '';
    const confirmed = await new Promise<boolean>((resolve) => {
      Alert.alert(
        'Import preview',
        `Found ${plural(result.valid.length, 'transaction', 'transactions')} in ${filename}.${skipped}\n\nUse a file exported from Tuckaway. Import them now? Existing transactions are kept.`,
        [
          { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
          { text: 'Import', onPress: () => resolve(true) },
        ],
        { cancelable: true, onDismiss: () => resolve(false) },
      );
    });
    if (!confirmed) return;
    try {
      const { added, skipped: dupes } = await importExpenses(result.valid);
      Alert.alert('Imported', `${added} added, ${dupes} already in Tuckaway.`);
    } catch {
      Alert.alert(
        'Import failed',
        'Some transactions may not have been added. Please try again.',
      );
    }
  };

  const handleImport = () => {
    void runImport(importFlow);
  };

  const handleFeedback = () => {
    const subject = encodeURIComponent('Tuckaway feedback');
    const body = encodeURIComponent(
      `\n\nTuckaway v${Constants.expoConfig?.version ?? ''}`,
    );
    Linking.openURL(
      `mailto:${SUPPORT_EMAIL}?subject=${subject}&body=${body}`,
    ).catch(() =>
      Alert.alert('No mail app found', `You can email us at ${SUPPORT_EMAIL}.`),
    );
  };

  const handleSignOut = () => {
    Alert.alert('Sign out?', 'Your expenses stay on this phone. You can sign back in any time.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign out',
        style: 'destructive',
        onPress: async () => {
          try {
            await signOutAll();
          } catch (e) {
            Alert.alert("Couldn't sign out", authErrorMessage(e));
          }
        },
      },
    ]);
  };

  const handleDeleteAccount = () => {
    Alert.alert(
      'Delete your account?',
      'This permanently deletes your Tuckaway account: the name, email, profile photo and ID held for sign-in. Expenses and settings on this phone are not deleted. You may be asked to sign in again to confirm.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete account',
          style: 'destructive',
          onPress: () =>
            void runBusy(async () => {
              try {
                if ((await deleteAccount()) === 'deleted') {
                  Alert.alert(
                    'Account deleted',
                    'Your account has been deleted. Expenses on this phone were not removed.',
                  );
                }
              } catch (e) {
                Alert.alert("Couldn't delete account", authErrorMessage(e));
              }
            }),
        },
      ],
    );
  };

  const handleSetScheme = (s: Scheme) => {
    setScheme(s);
    saveSettings({ themeScheme: s });
  };

  const handleSetAccent = (a: AccentKey) => {
    setAccent(a);
    saveSettings({ accent: a });
  };

  const handleSetDensity = (d: Density) => {
    saveSettings({ density: d });
  };

  /**
   * Asks for POST_NOTIFICATIONS only when the user opts in. If they decline
   * (or previously hard-denied, where the OS silently refuses to re-prompt) the
   * toggle stays off — showing it on while nothing can be posted would be a
   * lie the user has no way to debug.
   */
  const handleTogglePendingReminder = (next: boolean) => {
    if (!next) {
      saveSettings({ pendingReminderEnabled: false });
      cancelPendingReminder().catch(() => {});
      return;
    }
    void (async () => {
      const allowed = await requestReminderPermission();
      if (!allowed) {
        Alert.alert(
          'Notifications are blocked',
          'Tuckaway needs notification permission to remind you. Turn it on for Tuckaway in Android Settings → Apps → Tuckaway → Notifications.',
        );
        return;
      }
      await ensureReminderChannel();
      await updateSettings({ pendingReminderEnabled: true });
    })().catch(showSaveError);
  };

  /**
   * Turning capture (or SMS) on asks for consent first; nothing changes
   * unless the user agrees. Turning either off asks nothing. Turning capture
   * off also empties the capture files; turning only SMS off keeps queued app
   * captures, and the drain discards any queued SMS lines unread. Every change
   * is pushed to the native listener's allowlist; if that write fails the
   * setting is put back, so the switch never shows a state the listener
   * isn't in.
   */
  const changeCapture = async (
    patch: Partial<Settings>,
    ask?: () => Promise<boolean>,
  ) => {
    if (ask && !(await ask())) return;
    const prev = {
      notificationCaptureEnabled: settings.notificationCaptureEnabled,
      smsCaptureEnabled: settings.smsCaptureEnabled,
    };
    try {
      await updateSettings(patch);
      try {
        await syncAllowlist();
      } catch (e) {
        await updateSettings(prev);
        throw e;
      }
      if (patch.notificationCaptureEnabled === false) await clearCaptureFiles();
    } catch {
      Alert.alert(
        'Could not update capture settings',
        'Please try again.',
      );
    }
  };

  const handleToggleNotificationCapture = (next: boolean) => {
    if (!next) {
      void changeCapture({
        notificationCaptureEnabled: false,
        smsCaptureEnabled: false,
      });
      return;
    }
    // Clear the dashboard banner dismissal when the user re-enables capture,
    // so the setup banner reappears to guide them through permission grant.
    AsyncStorage.removeItem(NOTIFICATION_SETUP_DISMISS_KEY).catch(() => {});
    void changeCapture(
      { notificationCaptureEnabled: true },
      confirmCaptureConsent,
    );
  };

  const handleToggleSmsCapture = (next: boolean) => {
    void changeCapture(
      { smsCaptureEnabled: next },
      next ? confirmSmsConsent : undefined,
    );
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back"
          onPress={() => router.back()}
          hitSlop={8}
          style={({ pressed }) => pressed && styles.pressed}
        >
          <PIcon name="back" size={22} color={palette.ink} strokeWidth={2} />
        </Pressable>
        <Text style={styles.title}>Settings</Text>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
      >
        {FLAGS.enableSignIn ? (
          <>
          {user ? (
            <Card padding={16} radius={16} elevation="sm">
              <Text style={styles.profileName}>
                {user.displayName ?? 'Signed in'}
              </Text>
              <Text style={styles.profileEmail}>{user.email ?? ''}</Text>
            </Card>
          ) : (
            <Card padding={16} radius={16} elevation="sm">
              <Text style={styles.profileName}>Not signed in</Text>
              <Text style={styles.profileEmail}>
                Signing in is optional. Your expenses stay on this phone either
                way.
              </Text>
              <View style={styles.signInWrap}>
                <Button
                  label="Sign in"
                  size="lg"
                  variant="secondary"
                  onPress={() => router.push('/login')}
                  fullWidth
                />
              </View>
            </Card>
          )}
          </>
        ) : null}

        <Section title="Appearance" palette={palette}>
          <Row label="Theme" palette={palette}>
            <SegmentedControl
              options={[
                { value: 'light', label: 'Light' },
                { value: 'dark', label: 'Dark' },
                { value: 'system', label: 'System' },
              ]}
              value={scheme}
              onChange={handleSetScheme}
            />
          </Row>
          <Row label="Accent" palette={palette}>
            <AccentSwatchRow value={accentKey} onChange={handleSetAccent} />
          </Row>
          <Row label="Density" palette={palette}>
            <SegmentedControl
              options={[
                { value: 'compact', label: 'Compact' },
                { value: 'dense', label: 'Comfortable' },
              ]}
              value={settings.density}
              onChange={handleSetDensity}
            />
          </Row>
        </Section>

        <Section title="Notifications" palette={palette}>
          <View style={styles.toggleRow}>
            <View style={styles.toggleLabelWrap}>
              <Text style={styles.toggleLabel}>Capture from notifications</Text>
              <Text style={styles.toggleHint}>
                Finds bank and UPI transactions in your notifications and holds
                them for you to review.
              </Text>
            </View>
            <Toggle
              value={settings.notificationCaptureEnabled}
              onChange={handleToggleNotificationCapture}
              accessibilityLabel="Capture expenses from notifications"
            />
          </View>
          {settings.notificationCaptureEnabled ? (
            <View style={styles.toggleRow}>
              <View style={styles.toggleLabelWrap}>
                <Text style={styles.toggleLabel}>Capture from SMS</Text>
                <Text style={styles.toggleHint}>
                  Bank alerts that arrive as text messages. Off unless you turn
                  it on.
                </Text>
              </View>
              <Toggle
                value={settings.smsCaptureEnabled}
                onChange={handleToggleSmsCapture}
                accessibilityLabel="Capture expenses from SMS"
              />
            </View>
          ) : null}
          {settings.notificationCaptureEnabled ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Capture. Choose which apps are captured and check that it works."
              onPress={() => router.push('/notification-apps' as never)}
              style={({ pressed }) => [styles.navRow, pressed && styles.pressed]}
            >
              <View style={styles.toggleLabelWrap}>
                <Text style={styles.navLabel}>Capture</Text>
                <Text style={styles.toggleHint}>
                  Choose which apps are captured and check that it works.
                </Text>
              </View>
              <PIcon
                name="chevron"
                size={16}
                color={palette.inkSoft}
                strokeWidth={2}
              />
            </Pressable>
          ) : null}

          <View style={styles.toggleRow}>
            <View style={styles.toggleLabelWrap}>
              <Text style={styles.toggleLabel}>Remind me to review</Text>
              <Text style={styles.toggleHint}>
                If captured expenses are left unreviewed, Tuckaway nudges you once,
                about {REMINDER_DELAY_HOURS} hours after you close the app.
                Never while you&rsquo;re using it.
              </Text>
            </View>
            <Toggle
              value={settings.pendingReminderEnabled}
              onChange={handleTogglePendingReminder}
              accessibilityLabel="Remind me to review pending expenses"
            />
          </View>
        </Section>

        <Section title="Categories" palette={palette}>
          <CategoryManager />
        </Section>

        {FLAGS.enableExport ? (
          <Section title="Data" palette={palette}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Export expenses to CSV"
              onPress={handleExport}
              style={({ pressed }) => [styles.navRow, pressed && styles.pressed]}
            >
              <Text style={styles.navLabel}>Export to CSV</Text>
              <PIcon
                name="chevron"
                size={16}
                color={palette.inkSoft}
                strokeWidth={2}
              />
            </Pressable>
            {FLAGS.enableImport ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Import expenses from CSV"
                accessibilityState={{ busy: importing }}
                disabled={importing}
                onPress={handleImport}
                style={({ pressed }) => [styles.navRow, pressed && styles.pressed]}
              >
                <Text style={styles.navLabel}>
                  {importing ? 'Importing…' : 'Import from CSV'}
                </Text>
                {importing ? (
                  <ActivityIndicator size="small" color={palette.inkSoft} />
                ) : (
                  <PIcon
                    name="chevron"
                    size={16}
                    color={palette.inkSoft}
                    strokeWidth={2}
                  />
                )}
              </Pressable>
            ) : null}
          </Section>
        ) : null}

        {FLAGS.enableBudgets || FLAGS.enableRecurring ? (
          <Section title="Money" palette={palette}>
            {FLAGS.enableBudgets ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Open budgets"
                onPress={() => router.push('/budgets' as never)}
                style={({ pressed }) => [styles.navRow, pressed && styles.pressed]}
              >
                <Text style={styles.navLabel}>Budgets</Text>
                <PIcon
                  name="chevron"
                  size={16}
                  color={palette.inkSoft}
                  strokeWidth={2}
                />
              </Pressable>
            ) : null}
            {FLAGS.enableRecurring ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Open recurring expenses"
                onPress={() => router.push('/recurring' as never)}
                style={({ pressed }) => [styles.navRow, pressed && styles.pressed]}
              >
                <Text style={styles.navLabel}>Recurring expenses</Text>
                <PIcon
                  name="chevron"
                  size={16}
                  color={palette.inkSoft}
                  strokeWidth={2}
                />
              </Pressable>
            ) : null}
          </Section>
        ) : null}

        {FLAGS.enableDevRoutes ? (
          <Section title="Developer" palette={palette}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Open notification capture inspector"
              onPress={() => router.push('/dev/notifications' as never)}
              style={({ pressed }) => [styles.navRow, pressed && styles.pressed]}
            >
              <Text style={styles.navLabel}>Notification inspector</Text>
              <PIcon
                name="chevron"
                size={16}
                color={palette.inkSoft}
                strokeWidth={2}
              />
            </Pressable>
            {FLAGS.enableDevPending ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Open pending tray sandbox"
                onPress={() => router.push('/dev/pending' as never)}
                style={({ pressed }) => [styles.navRow, pressed && styles.pressed]}
              >
                <Text style={styles.navLabel}>Pending tray sandbox</Text>
                <PIcon
                  name="chevron"
                  size={16}
                  color={palette.inkSoft}
                  strokeWidth={2}
                />
              </Pressable>
            ) : null}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Open primitives sandbox"
              onPress={() => router.push('/dev/primitives' as never)}
              style={({ pressed }) => [styles.navRow, pressed && styles.pressed]}
            >
              <Text style={styles.navLabel}>Primitives sandbox</Text>
              <PIcon
                name="chevron"
                size={16}
                color={palette.inkSoft}
                strokeWidth={2}
              />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Open icons sandbox"
              onPress={() => router.push('/dev/icons' as never)}
              style={({ pressed }) => [styles.navRow, pressed && styles.pressed]}
            >
              <Text style={styles.navLabel}>Icons sandbox</Text>
              <PIcon
                name="chevron"
                size={16}
                color={palette.inkSoft}
                strokeWidth={2}
              />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Open charts sandbox"
              onPress={() => router.push('/dev/charts' as never)}
              style={({ pressed }) => [styles.navRow, pressed && styles.pressed]}
            >
              <Text style={styles.navLabel}>Charts sandbox</Text>
              <PIcon
                name="chevron"
                size={16}
                color={palette.inkSoft}
                strokeWidth={2}
              />
            </Pressable>
          </Section>
        ) : null}

        <Section title="About" palette={palette}>
          <Pressable
            accessibilityRole="link"
            accessibilityLabel="Privacy policy"
            onPress={() => Linking.openURL(PRIVACY_POLICY_URL).catch(() => {})}
            style={({ pressed }) => [styles.navRow, pressed && styles.pressed]}
          >
            <Text style={styles.navLabel}>Privacy policy</Text>
            <PIcon
              name="chevron"
              size={16}
              color={palette.inkSoft}
              strokeWidth={2}
            />
          </Pressable>
          <Pressable
            accessibilityRole="link"
            accessibilityLabel="Send feedback"
            onPress={handleFeedback}
            style={({ pressed }) => [styles.navRow, pressed && styles.pressed]}
          >
            <Text style={styles.navLabel}>Send feedback</Text>
            <PIcon
              name="chevron"
              size={16}
              color={palette.inkSoft}
              strokeWidth={2}
            />
          </Pressable>
          {FLAGS.enableSignIn ? (
            <Pressable
              accessibilityRole="link"
              accessibilityLabel="How to delete your account"
              onPress={() =>
                Linking.openURL(ACCOUNT_DELETION_URL).catch(() => {})
              }
              style={({ pressed }) => [styles.navRow, pressed && styles.pressed]}
            >
              <Text style={styles.navLabel}>How to delete your account</Text>
              <PIcon
                name="chevron"
                size={16}
                color={palette.inkSoft}
                strokeWidth={2}
              />
            </Pressable>
          ) : null}
        </Section>

        {FLAGS.enableSignIn && user ? (
          <View style={styles.signOutWrap}>
            <Button
              label="Sign out"
              size="lg"
              variant="secondary"
              onPress={handleSignOut}
              fullWidth
            />
            <Button
              label="Delete account"
              size="lg"
              variant="secondary"
              onPress={handleDeleteAccount}
              loading={deleting}
              fullWidth
            />
          </View>
        ) : null}

        <Text style={styles.versionLabel}>
          {`Tuckaway v${Constants.expoConfig?.version ?? ''} · local-first`}
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

function Section({
  title,
  children,
  palette,
}: {
  title: string;
  children: ReactNode;
  palette: Palette;
}) {
  return (
    <View style={{ gap: 10 }}>
      <Text
        style={{
          fontFamily: 'Inter_600SemiBold',
          fontSize: 12,
          letterSpacing: 0.4,
          textTransform: 'uppercase',
          color: palette.inkMuted,
          paddingHorizontal: 4,
        }}
      >
        {title}
      </Text>
      <Card padding={14} radius={14} elevation="sm">
        <View style={{ gap: 16 }}>{children}</View>
      </Card>
    </View>
  );
}

function Row({
  label,
  children,
  palette,
}: {
  label: string;
  children: ReactNode;
  palette: Palette;
}) {
  return (
    <View style={{ gap: 8 }}>
      <Text
        style={{
          fontFamily: 'Inter_500Medium',
          fontSize: 12,
          color: palette.inkMuted,
        }}
      >
        {label}
      </Text>
      {children}
    </View>
  );
}

function makeStyles(palette: Palette) {
  return StyleSheet.create({
    safe: {
      flex: 1,
      backgroundColor: palette.bg,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 18,
      paddingTop: 12,
      paddingBottom: 12,
    },
    headerSpacer: {
      width: 22,
    },
    title: {
      fontFamily: 'DMSerifDisplay_400Regular',
      fontSize: 22,
      color: palette.ink,
      letterSpacing: -0.4,
    },
    pressed: {
      opacity: 0.7,
    },
    scroll: {
      flex: 1,
    },
    scrollContent: {
      padding: 16,
      gap: 18,
      paddingBottom: 60,
    },
    profileName: {
      fontFamily: 'Inter_600SemiBold',
      fontSize: 15,
      color: palette.ink,
    },
    profileEmail: {
      fontFamily: 'Inter_400Regular',
      fontSize: 12,
      color: palette.inkMuted,
      marginTop: 2,
    },
    signOutWrap: {
      marginTop: 8,
      gap: 10,
    },
    signInWrap: {
      marginTop: 12,
    },
    versionLabel: {
      fontFamily: 'Inter_400Regular',
      fontSize: 11,
      color: palette.inkSoft,
      textAlign: 'center',
      marginTop: 12,
    },
    navRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingVertical: 8,
      minHeight: 48,
    },
    navLabel: {
      fontFamily: 'Inter_500Medium',
      fontSize: 14,
      color: palette.ink,
    },
    toggleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    toggleLabelWrap: {
      flex: 1,
    },
    toggleLabel: {
      fontFamily: 'Inter_500Medium',
      fontSize: 14,
      color: palette.ink,
    },
    toggleHint: {
      fontFamily: 'Inter_400Regular',
      fontSize: 12,
      lineHeight: 16,
      color: palette.inkMuted,
      marginTop: 4,
    },
  });
}
