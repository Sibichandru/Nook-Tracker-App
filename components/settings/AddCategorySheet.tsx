import {
  BottomSheetBackdrop,
  type BottomSheetBackdropProps,
  BottomSheetModal,
  BottomSheetScrollView,
} from '@gorhom/bottom-sheet';
import * as Haptics from 'expo-haptics';
import {
  forwardRef,
  useCallback,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/Button';
import { FieldLabel } from '@/components/ui/FieldLabel';
import { IconCircle } from '@/components/ui/IconCircle';
import { type PIconName } from '@/components/ui/PIcon';
import { SHEET_MAX_HEIGHT_RATIO, SheetHeader } from '@/components/ui/SheetHeader';
import { TextField } from '@/components/ui/TextField';
import { ACCENTS, CATEGORY_COLORS, withAlpha } from '@/constants/theme';
import { useStore } from '@/lib/store';
import { type Palette, useTheme } from '@/lib/theme';
import { useBusy } from '@/lib/useBusy';

export type AddCategorySheetRef = {
  open: () => void;
  close: () => void;
};

type AddCategorySheetProps = {
  /** Called whenever the sheet closes, for any reason (saved, swiped, backdrop). */
  onDismiss?: () => void;
};

// What a screen reader says for each of CATEGORY_COLORS.
const COLOR_NAMES: Record<string, string> = {
  ...Object.fromEntries(Object.values(ACCENTS).map((a) => [a.base, a.name])),
  '#E07A5F': 'Terracotta',
  '#4E8098': 'Steel blue',
  '#9B6BCF': 'Purple',
  '#3C9D8E': 'Jade',
  '#D36FA2': 'Pink',
};

// Curated subset of PIcon names suitable for categories
const ICON_OPTIONS: PIconName[] = [
  'food',
  'transport',
  'shopping',
  'home',
  'bills',
  'fun',
  'health',
  'salary',
  'travel',
  'coffee',
  'wallet',
  'card',
  'cash',
  'tag',
  'note',
];

export const AddCategorySheet = forwardRef<AddCategorySheetRef, AddCategorySheetProps>(
  function AddCategorySheet({ onDismiss }, ref) {
    const { palette } = useTheme();
    // Edge-to-edge: keep Save above the system bar and the sheet below the status bar.
    const insets = useSafeAreaInsets();
    const styles = makeStyles(palette, insets.bottom);
    const sheetRef = useRef<BottomSheetModal>(null);
    const { height: windowHeight } = useWindowDimensions();
    const addCategory = useStore((s) => s.addCategory);
    const categories = useStore((s) => s.categories);

    const [name, setName] = useState('');
    const [icon, setIcon] = useState<PIconName>('wallet');
    const [color, setColor] = useState<string>(CATEGORY_COLORS[0]);

    useImperativeHandle(
      ref,
      () => ({
        open: () => {
          setName('');
          setIcon('wallet');
          setColor(CATEGORY_COLORS[0]);
          sheetRef.current?.present();
        },
        close: () => sheetRef.current?.dismiss(),
      }),
      [],
    );

    const [busy, run] = useBusy();

    const taken = categories.some(
      (c) => c.name.trim().toLowerCase() === name.trim().toLowerCase(),
    );

    const handleSave = async () => {
      if (!name.trim() || taken) return;
      await addCategory({
        name: name.trim(),
        icon,
        color,
        custom: true,
      });
      Haptics.notificationAsync(
        Haptics.NotificationFeedbackType.Success,
      ).catch(() => {});
      sheetRef.current?.dismiss();
    };

    const renderBackdrop = useCallback(
      (props: BottomSheetBackdropProps) => (
        <BottomSheetBackdrop
          {...props}
          appearsOnIndex={0}
          disappearsOnIndex={-1}
          opacity={0.45}
        />
      ),
      [],
    );

    const maxSheetHeight = useMemo(
      () => windowHeight * SHEET_MAX_HEIGHT_RATIO,
      [windowHeight],
    );

    return (
      <BottomSheetModal
        ref={sheetRef}
        enableDynamicSizing
        maxDynamicContentSize={maxSheetHeight}
        topInset={insets.top}
        backdropComponent={renderBackdrop}
        backgroundStyle={{ backgroundColor: palette.surface }}
        handleIndicatorStyle={{ backgroundColor: palette.borderStrong }}
        keyboardBehavior="interactive"
        onDismiss={onDismiss}
      >
        {/* Scrolls when taller than the sheet (short phones, keyboard open).
            "handled" lets Save be tapped while the keyboard is up. */}
        <BottomSheetScrollView
          contentContainerStyle={styles.container}
          keyboardShouldPersistTaps="handled"
        >
          <SheetHeader title="New category" />

          <View style={styles.body}>
            <View style={styles.preview}>
              <IconCircle name={icon} color={color} size={56} />
              <Text style={styles.previewName}>{name || 'New category'}</Text>
            </View>

            <View style={styles.section}>
              <TextField
                label="Name"
                placeholder="e.g. Pets, Gifts, Side hustle"
                value={name}
                onChangeText={setName}
              />
              {taken && name.trim() ? (
                <Text style={styles.error}>You already have a category with that name.</Text>
              ) : null}
            </View>

            <View style={styles.section}>
              <FieldLabel>Icon</FieldLabel>
              <View style={styles.iconGrid}>
                {ICON_OPTIONS.map((n) => (
                  <Pressable
                    key={n}
                    accessibilityRole="button"
                    accessibilityState={{ selected: n === icon }}
                    accessibilityLabel={n.charAt(0).toUpperCase() + n.slice(1)}
                    onPress={() => setIcon(n)}
                    style={[
                      styles.iconTile,
                      n === icon && {
                        backgroundColor: withAlpha(color, 0.13),
                        borderColor: color,
                      },
                    ]}
                  >
                    <IconCircle name={n} color={color} size={30} />
                  </Pressable>
                ))}
              </View>
            </View>

            <View style={styles.section}>
              <FieldLabel>Color</FieldLabel>
              <View style={styles.colorGrid}>
                {CATEGORY_COLORS.map((c, i) => (
                  <Pressable
                    key={c}
                    accessibilityRole="button"
                    accessibilityState={{ selected: c === color }}
                    accessibilityLabel={COLOR_NAMES[c] ?? `Colour ${i + 1}`}
                    onPress={() => setColor(c)}
                    // 32 + 8 + 8 = 48dp; the grid gap of 16 keeps
                    // neighbouring targets from overlapping.
                    hitSlop={8}
                    style={[
                      styles.colorSwatch,
                      {
                        backgroundColor: c,
                        borderColor: c === color ? palette.ink : 'transparent',
                      },
                    ]}
                  />
                ))}
              </View>
            </View>
          </View>

          <View style={styles.footer}>
            <Button
              label="Save category"
              variant="primary"
              icon="check"
              onPress={() => void run(handleSave)}
              loading={busy}
              disabled={!name.trim() || taken}
              fullWidth
            />
          </View>
        </BottomSheetScrollView>
      </BottomSheetModal>
    );
  },
);

function makeStyles(palette: Palette, bottomInset: number) {
  return StyleSheet.create({
    container: {
      paddingHorizontal: 18,
      paddingTop: 6,
      paddingBottom: 18 + bottomInset,
      gap: 12,
    },
    body: {
      paddingTop: 4,
      paddingBottom: 4,
      gap: 18,
    },
    preview: {
      alignItems: 'center',
      gap: 8,
    },
    previewName: {
      fontFamily: 'Inter_600SemiBold',
      fontSize: 15,
      color: palette.ink,
    },
    section: {
      gap: 8,
    },
    error: {
      fontFamily: 'Inter_500Medium',
      fontSize: 12,
      color: palette.negative,
      paddingHorizontal: 4,
    },
    iconGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    iconTile: {
      width: 48,
      height: 48,
      borderRadius: 12,
      borderWidth: 1.5,
      borderColor: palette.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    colorGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 16,
    },
    colorSwatch: {
      width: 32,
      height: 32,
      borderRadius: 999,
      borderWidth: 2.5,
    },
    footer: {
      paddingTop: 4,
    },
  });
}
