import { GoogleSigninButton } from '@react-native-google-signin/google-signin';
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

import { PRIVACY_POLICY_URL } from '@/constants/links';
import { ACCENTS } from '@/constants/theme';
import { authErrorMessage, signInWithGoogle } from '@/lib/auth';
import { type Palette, useTheme } from '@/lib/theme';

export default function LoginScreen() {
  const { palette, effectiveScheme } = useTheme();
  const styles = useMemo(() => makeStyles(palette), [palette]);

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

        <GoogleSigninButton
          size={GoogleSigninButton.Size.Wide}
          color={
            effectiveScheme === 'dark'
              ? GoogleSigninButton.Color.Dark
              : GoogleSigninButton.Color.Light
          }
          disabled={signingIn}
          onPress={handleGoogleSignIn}
          style={styles.googleButton}
        />
        {signingIn ? (
          <ActivityIndicator color={palette.ink} style={styles.spinner} />
        ) : null}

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

function makeStyles(palette: Palette) {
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
    googleButton: {
      width: '100%',
      height: 48,
      marginBottom: 12,
    },
    spinner: {
      marginBottom: 12,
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
