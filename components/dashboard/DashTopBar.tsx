import { router, useFocusEffect } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useState } from 'react';
import { AppState, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Extrapolation,
  interpolate,
  type SharedValue,
  useAnimatedStyle,
} from 'react-native-reanimated';

import { PIcon } from '@/components/ui/PIcon';
import { useAuth } from '@/lib/auth-context';
import { FLAGS } from '@/lib/featureFlags';
import { type Palette, useTheme } from '@/lib/theme';

function getGreeting(date = new Date()): string {
  const h = date.getHours();
  if (h < 12) return 'Good morning,';
  if (h < 17) return 'Good afternoon,';
  return 'Good evening,';
}

function initialsFromName(name: string | null | undefined): string {
  if (!name) return 'GU';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

type DashTopBarProps = {
  /** Shared scroll offset from the dashboard's ScrollView; drives the hairline border */
  scrollY?: SharedValue<number>;
};

export function DashTopBar({ scrollY }: DashTopBarProps) {
  const { palette, accent } = useTheme();
  const { user } = useAuth();
  const styles = makeStyles(palette, accent.onFill);
  // Tracks the URL that failed, so a new photo URL gets a fresh try.
  const [failedPhoto, setFailedPhoto] = useState<string | null>(null);
  const showPhoto = !!user?.photoURL && failedPhoto !== user.photoURL;
  const initials = initialsFromName(user?.displayName);
  const displayName = user?.displayName?.split(' ')[0] ?? 'Guest';
  // The dashboard stays mounted for days, so the greeting is re-read whenever
  // it regains focus or the app comes back to the foreground. `ui.today` alone
  // wouldn't do: it only changes at midnight.
  const [greeting, setGreeting] = useState(getGreeting);
  useFocusEffect(
    useCallback(() => {
      setGreeting(getGreeting());
      const sub = AppState.addEventListener('change', (state) => {
        if (state === 'active') setGreeting(getGreeting());
      });
      return () => sub.remove();
    }, []),
  );

  const borderStyle = useAnimatedStyle(() => {
    const y = scrollY?.value ?? 0;
    return {
      opacity: interpolate(y, [0, 20], [0, 1], Extrapolation.CLAMP),
    };
  });

  const handleSearch = () => {
    router.push('/search' as never);
  };

  const handleReports = () => {
    router.push('/reports' as never);
  };

  return (
    <View style={styles.bar}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Account and settings"
        // Typed routes refresh on next `expo start`; cast covers the gap.
        onPress={() => router.push('/settings' as never)}
        style={styles.left}
      >
        <LinearGradient
          colors={[accent.fill, accent.deep]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.avatar}
        >
          {showPhoto && user?.photoURL ? (
            <Image
              source={{ uri: user.photoURL }}
              accessibilityIgnoresInvertColors
              onError={() => setFailedPhoto(user.photoURL)}
              style={styles.avatarImage}
            />
          ) : (
            <Text style={styles.avatarText}>{initials}</Text>
          )}
        </LinearGradient>
        <View style={styles.nameCol}>
          <Text style={styles.greeting}>{greeting}</Text>
          <Text style={styles.name} numberOfLines={1}>
            {displayName}
          </Text>
        </View>
      </Pressable>

      <View style={styles.right}>
        {FLAGS.enableSearch ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Search"
            onPress={handleSearch}
            style={styles.iconButton}
          >
            <PIcon
              name="search"
              size={20}
              color={palette.ink}
              strokeWidth={2}
            />
          </Pressable>
        ) : null}
        {FLAGS.enableReports ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Reports"
            onPress={handleReports}
            style={styles.iconButton}
          >
            <PIcon
              name="trend"
              size={20}
              color={palette.ink}
              strokeWidth={2}
            />
          </Pressable>
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Settings"
          onPress={() => router.push('/settings' as never)}
          style={styles.iconButton}
        >
          <PIcon
            name="settings"
            size={20}
            color={palette.ink}
            strokeWidth={2}
          />
        </Pressable>
      </View>

      <Animated.View
        pointerEvents="none"
        style={[
          styles.borderLine,
          { backgroundColor: palette.border },
          borderStyle,
        ]}
      />
    </View>
  );
}

function makeStyles(palette: Palette, onAccent: string) {
  return StyleSheet.create({
    bar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 18,
      paddingTop: 12,
      paddingBottom: 10,
    },
    left: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      flexShrink: 1,
      minHeight: 48,
    },
    nameCol: {
      flexShrink: 1,
    },
    avatar: {
      width: 34,
      height: 34,
      borderRadius: 999,
      alignItems: 'center',
      justifyContent: 'center',
    },
    avatarImage: {
      width: 34,
      height: 34,
      borderRadius: 999,
    },
    avatarText: {
      color: onAccent,
      fontFamily: 'Inter_600SemiBold',
      fontSize: 13,
    },
    greeting: {
      fontFamily: 'Inter_400Regular',
      fontSize: 11.5,
      color: palette.inkMuted,
    },
    name: {
      fontFamily: 'Inter_700Bold',
      fontSize: 15,
      color: palette.ink,
    },
    right: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    iconButton: {
      width: 48,
      height: 48,
      alignItems: 'center',
      justifyContent: 'center',
    },
    borderLine: {
      position: 'absolute',
      bottom: 0,
      left: 0,
      right: 0,
      height: StyleSheet.hairlineWidth,
    },
  });
}
