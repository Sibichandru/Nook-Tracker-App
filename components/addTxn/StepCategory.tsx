import { useEffect, useRef } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import {
  AddCategorySheet,
  type AddCategorySheetRef,
} from '@/components/settings/AddCategorySheet';
import { Button } from '@/components/ui/Button';
import { IconCircle } from '@/components/ui/IconCircle';
import {
  categoryColor,
  categoryIcon,
} from '@/components/ui/categoryVisuals';
import { withAlpha } from '@/constants/theme';
import { useStore } from '@/lib/store';
import { type Palette, useTheme } from '@/lib/theme';

type StepCategoryProps = {
  categoryId: string | null;
  /** The transaction's category when the sheet opened; null for a new one. */
  openedCategoryId: string | null;
  error?: string;
  onCategoryChange: (id: string) => void;
};

export function StepCategory({
  categoryId,
  openedCategoryId,
  error,
  onCategoryChange,
}: StepCategoryProps) {
  const { palette } = useTheme();
  const styles = makeStyles(palette);
  const categories = useStore((s) => s.categories);
  // 'uncategorized' is the fallback for captured items and deleted categories,
  // not a choice: shown only when the transaction had it on opening, so a
  // captured item can be seen as uncategorized and moved off it. Decided from
  // the opening value, not the draft, so the tiles don't shift on a pick.
  const choices = categories.filter(
    (c) => c.id !== 'uncategorized' || c.id === openedCategoryId,
  );

  const newSheetRef = useRef<AddCategorySheetRef>(null);
  // Category ids when "New category" was tapped; null when idle.
  const knownIds = useRef<string[] | null>(null);

  const handleNewCategory = () => {
    knownIds.current = categories.map((c) => c.id);
    newSheetRef.current?.open();
  };

  // Select the category the sheet just created. The draft lives in the parent
  // sheet, which stays mounted underneath, so nothing typed is lost.
  useEffect(() => {
    const known = knownIds.current;
    if (!known) return;
    const added = categories.find((c) => !known.includes(c.id));
    if (added) {
      knownIds.current = null;
      onCategoryChange(added.id);
    }
  }, [categories, onCategoryChange]);

  // Forget the snapshot on leaving the step so a later, unrelated category is
  // never auto-selected.
  useEffect(
    () => () => {
      knownIds.current = null;
    },
    [],
  );

  return (
    <View style={styles.container}>
      {error ? <Text style={styles.error}>{error}</Text> : null}

      <View style={styles.grid}>
        {choices.map((c) => {
          const selected = c.id === categoryId;
          return (
            <Pressable
              key={c.id}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              accessibilityLabel={c.name}
              onPress={() => {
                // Picking a tile means the add-category sheet was dismissed
                // without creating anything: drop the snapshot.
                knownIds.current = null;
                onCategoryChange(c.id);
              }}
              style={[
                styles.tile,
                {
                  borderColor: selected ? c.color : palette.border,
                  backgroundColor: selected
                    ? withAlpha(c.color, 0.13)
                    : palette.surfaceAlt,
                  borderWidth: selected ? 1.5 : 1,
                },
              ]}
            >
              <IconCircle
                name={categoryIcon(c)}
                color={categoryColor(c)}
                size={34}
              />
              {/* Long names shrink to fit the square tile instead of being cut. */}
              <Text
                style={styles.label}
                numberOfLines={1}
                adjustsFontSizeToFit
                maxFontSizeMultiplier={1.2}
              >
                {c.name}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Button
        label="New category"
        icon="plus"
        variant="secondary"
        onPress={handleNewCategory}
        fullWidth
      />

      <AddCategorySheet
        ref={newSheetRef}
        // Closed for any reason: a category that shows up later is not ours.
        onDismiss={() => {
          knownIds.current = null;
        }}
      />
    </View>
  );
}

function makeStyles(palette: Palette) {
  return StyleSheet.create({
    container: {
      gap: 14,
      paddingTop: 4,
    },
    grid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'space-between',
      // No `gap`: Yoga counts it when wrapping, so four 23.5% tiles + gap wrap to 3 per row.
      rowGap: 10,
    },
    tile: {
      width: '23.5%',
      aspectRatio: 1,
      borderRadius: 14,
      paddingHorizontal: 4,
      paddingVertical: 8,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
    },
    label: {
      fontFamily: 'Inter_500Medium',
      fontSize: 11,
      color: palette.ink,
      textAlign: 'center',
    },
    error: {
      fontFamily: 'Inter_500Medium',
      fontSize: 12,
      color: palette.negative,
      textAlign: 'center',
    },
  });
}
