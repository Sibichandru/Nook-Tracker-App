import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { PRIVACY_POLICY_URL } from '@/constants/links';
import { ACCENTS } from '@/constants/theme';
import { authErrorMessage, signInWithGoogle } from '@/lib/auth';
import { type Palette, useTheme } from '@/lib/theme';

export default function LoginScreen() {
  const { palette, effectiveScheme } = useTheme();
  const styles = useMemo(
    () => makeStyles(palette, effectiveScheme === 'dark'),
    [palette, effectiveScheme],
  );

  const [signingIn, setSigningIn] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGoogleSignIn = async () => {
    if (signingIn) return;
    setError(null);
    setSigningIn(true);
    try {
      const user = await signInWithGoogle();
      // null = user cancelled the picker — stay on login.
      // On success, onAuthStateChanged fires → AuthLayout sees `user` →
      // redirects to /dashboard automatically. No manual navigation here.
      if (!user) return;
    } catch (e: unknown) {
      setError(authErrorMessage(e));
    } finally {
      setSigningIn(false);
    }
  };

  // Reached right after onboarding and from Settings.
  const handleSkip = () =>
    router.canGoBack() ? router.back() : router.replace('/dashboard');

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar style={effectiveScheme === 'dark' ? 'light' : 'dark'} />

      <View style={styles.content}>
        <View style={styles.brandRow}>
          <View style={styles.brandIcon}>
            <Text style={styles.brandGlyph}>₹</Text>
          </View>
          <Text style={styles.brandName}>Tuckaway</Text>
        </View>

        <Text style={styles.headline}>Where did{'\n'}the money go?</Text>

        <Text style={styles.supporting}>
          Signing in is optional. Tuckaway uses your Google name, email and
          profile photo to identify your account. Your expenses stay on this
          phone either way.
        </Text>

        <View style={styles.spacer} />

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Sign in with Google"
          accessibilityState={{ disabled: signingIn, busy: signingIn }}
          disabled={signingIn}
          onPress={handleGoogleSignIn}
          style={({ pressed }) => [
            styles.googleButton,
            pressed && styles.pressed,
          ]}
        >
          {signingIn ? (
            <ActivityIndicator color={styles.googleLabel.color} />
          ) : (
            <>
              <GoogleG />
              <Text style={styles.googleLabel}>Sign in with Google</Text>
            </>
          )}
        </Pressable>

        {error ? <Text style={styles.error}>{error}</Text> : null}

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Continue without signing in"
          hitSlop={12}
          onPress={handleSkip}
          style={({ pressed }) => [
            styles.guestButton,
            pressed && styles.pressed,
          ]}
        >
          <Text style={styles.guestButtonText}>Not now</Text>
        </Pressable>

        <Pressable
          accessibilityRole="link"
          accessibilityLabel="Privacy Policy"
          hitSlop={12}
          onPress={() => Linking.openURL(PRIVACY_POLICY_URL).catch(() => {})}
        >
          <Text style={[styles.footer, styles.footerLink]}>Privacy Policy</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

/** Google's "G" in its standard colours, as its sign-in branding rules require. */
function GoogleG() {
  return (
    <Svg width={20} height={20} viewBox="0 0 18 18">
      <Path
        fill="#4285F4"
        d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844c-.209 1.125-.843 2.078-1.796 2.717v2.258h2.908c1.702-1.567 2.684-3.874 2.684-6.615z"
      />
      <Path
        fill="#34A853"
        d="M9 18c2.43 0 4.467-.806 5.956-2.18l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 0 0 9 18z"
      />
      <Path
        fill="#FBBC05"
        d="M3.964 10.71A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.71V4.958H.957A8.996 8.996 0 0 0 0 9c0 1.452.348 2.827.957 4.042l3.007-2.332z"
      />
      <Path
        fill="#EA4335"
        d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.958L3.964 7.29C4.672 5.163 6.656 3.58 9 3.58z"
      />
    </Svg>
  );
}

function makeStyles(palette: Palette, dark: boolean) {
  // Google's own button themes: its light button on our dark screen, its dark
  // button on our light screen, so the main action stands out in both.
  const google = dark
    ? { fill: '#FFFFFF', stroke: '#747775', text: '#1F1F1F' }
    : { fill: '#131314', stroke: '#8E918F', text: '#E3E3E3' };

  return StyleSheet.create({
    safe: {
      flex: 1,
      backgroundColor: palette.bg,
    },
    content: {
      flex: 1,
      paddingHorizontal: 24,
      paddingVertical: 24,
    },
    brandRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      marginBottom: 32,
    },
    brandIcon: {
      width: 36,
      height: 36,
      borderRadius: 10,
      backgroundColor: ACCENTS.plum.base,
      alignItems: 'center',
      justifyContent: 'center',
    },
    brandGlyph: {
      color: '#FFFFFF',
      fontFamily: 'Inter_700Bold',
      fontSize: 18,
    },
    brandName: {
      fontFamily: 'Inter_700Bold',
      fontSize: 20,
      color: palette.ink,
    },
    headline: {
      fontFamily: 'DMSerifDisplay_400Regular',
      fontSize: 36,
      lineHeight: 42,
      letterSpacing: -1,
      color: palette.ink,
      marginBottom: 16,
    },
    supporting: {
      fontFamily: 'Inter_400Regular',
      fontSize: 15,
      lineHeight: 22,
      color: palette.inkMuted,
      marginBottom: 20,
    },
    spacer: {
      flex: 1,
    },
    // Same shape as the app's large Button (components/ui/Button.tsx).
    googleButton: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 10,
      minHeight: 54,
      paddingHorizontal: 20,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: google.stroke,
      backgroundColor: google.fill,
      marginBottom: 12,
    },
    // ponytail: app font, not the Roboto Medium Google's guideline names; swap if
    // Google's brand review ever objects.
    googleLabel: {
      fontFamily: 'Inter_600SemiBold',
      fontSize: 16,
      color: google.text,
    },
    error: {
      fontFamily: 'Inter_400Regular',
      fontSize: 13,
      color: palette.negative,
      textAlign: 'center',
      marginBottom: 8,
    },
    guestButton: {
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: 48,
      marginBottom: 8,
    },
    guestButtonText: {
      fontFamily: 'Inter_500Medium',
      fontSize: 15,
      color: palette.inkMuted,
    },
    footer: {
      minHeight: 48,
      textAlignVertical: 'center',
      fontFamily: 'Inter_400Regular',
      textAlign: 'center',
      fontSize: 12,
      color: palette.inkSoft,
    },
    footerLink: {
      textDecorationLine: 'underline',
      color: palette.inkMuted,
    },
    pressed: {
      opacity: 0.7,
    },
  });
}
