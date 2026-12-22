import { router } from 'expo-router';
import { useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PRIVACY_POLICY_URL } from '@/constants/links';
import { OnboardSlide } from '@/components/onboarding/OnboardSlide';
import { Button } from '@/components/ui/Button';
import { NookMark, NookWordmark } from '@/components/ui/NookMark';
import { type PIconName } from '@/components/ui/PIcon';
import { StepDots } from '@/components/ui/StepDots';
import { FLAGS } from '@/lib/featureFlags';
import { useStore } from '@/lib/store';
import { type Palette, useTheme } from '@/lib/theme';

type Slide = {
  icon: PIconName;
  headline: string;
  body: string;
};

const SLIDES: Slide[] = [
  {
    icon: 'note',
    headline: 'Add transactions in seconds',
    body: 'Enter an amount and pick a category. Set a monthly budget to see how much is left.',
  },
  {
    icon: 'bell',
    headline: 'Capture finds payments',
    body: 'Capture can read bank and UPI notifications and list the payments for you to review. It is off until you turn on Capture from notifications in Settings.',
  },
  {
    icon: 'wallet',
    headline: 'Your data stays on this phone',
    body: 'Signing in is optional. Your transactions stay on this phone either way.',
  },
];

export default function OnboardingScreen() {
  const { palette } = useTheme();
  const styles = makeStyles(palette);
  const updateSettings = useStore((s) => s.updateSettings);
  const [step, setStep] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const finish = () => {
    setError(null);
    updateSettings({ onboarded: true })
      // Offer the optional Google sign-in once, right after onboarding.
      .then(() => router.replace(FLAGS.enableSignIn ? '/login' : '/'))
      .catch(() => setError("Couldn't save that. Please try again."));
  };

  const handleNext = () => {
    if (step < SLIDES.length - 1) {
      setStep(step + 1);
    } else {
      finish();
    }
  };

  const handleSkip = () => finish();

  const slide = SLIDES[step];
  const isLast = step === SLIDES.length - 1;

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.topBar}>
        <View style={styles.topPlaceholder} />
        <StepDots total={SLIDES.length} current={step} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Skip onboarding"
          hitSlop={12}
          onPress={handleSkip}
          style={({ pressed }) => [styles.skipTarget, pressed && styles.pressed]}
        >
          <Text style={styles.skip}>Skip</Text>
        </Pressable>
      </View>

      {/* Brand the first screen only. On later slides the illustration is the
          focus, and a persistent lockup would compete with it. */}
      {step === 0 ? (
        <View style={styles.brand}>
          <NookMark size={44} />
          <NookWordmark size={26} />
        </View>
      ) : null}

      <View style={styles.body}>
        <OnboardSlide
          icon={slide.icon}
          headline={slide.headline}
          body={slide.body}
        />
      </View>

      <View style={styles.footer}>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <Button
          label={isLast ? 'Get started' : 'Next'}
          variant="primary"
          icon={isLast ? 'check' : 'chevron'}
          onPress={handleNext}
          fullWidth
        />
        <Pressable
          accessibilityRole="link"
          accessibilityLabel="Privacy policy"
          hitSlop={12}
          style={styles.policyTarget}
          onPress={() => Linking.openURL(PRIVACY_POLICY_URL).catch(() => {})}
        >
          <Text style={styles.policyLink}>Privacy policy</Text>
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
    topBar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 20,
      paddingTop: 12,
      paddingBottom: 8,
    },
    topPlaceholder: {
      minWidth: 48,
    },
    skipTarget: {
      minWidth: 48,
      minHeight: 48,
      alignItems: 'flex-end',
      justifyContent: 'center',
    },
    error: {
      fontFamily: 'Inter_400Regular',
      fontSize: 13,
      color: palette.negative,
      textAlign: 'center',
      marginBottom: 8,
    },
    policyTarget: {
      minHeight: 48,
      justifyContent: 'center',
    },
    policyLink: {
      fontFamily: 'Inter_500Medium',
      fontSize: 13,
      textAlign: 'center',
      textDecorationLine: 'underline',
      color: palette.inkMuted,
    },
    skip: {
      fontFamily: 'Inter_500Medium',
      fontSize: 14,
      color: palette.inkMuted,
      textAlign: 'right',
    },
    pressed: {
      opacity: 0.6,
    },
    brand: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 12,
      paddingTop: 8,
    },
    body: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
    },
    footer: {
      paddingHorizontal: 20,
      paddingBottom: 12,
    },
  });
}
