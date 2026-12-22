import { useRef } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  AddRecurringSheet,
  type AddRecurringSheetRef,
} from '@/components/recurring/AddRecurringSheet';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { IconCircle } from '@/components/ui/IconCircle';
import { EmptyState } from '@/components/ui/EmptyState';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { Toggle } from '@/components/ui/Toggle';
import {
  categoryColor,
  categoryIcon,
} from '@/components/ui/categoryVisuals';
import { THEME } from '@/constants/theme';
import { formatINR } from '@/lib/domain/currency';
import { fmtDate } from '@/lib/domain/dates';
import { describeFrequency, resumeCursor } from '@/lib/domain/recurring';
import { useStore } from '@/lib/store';
import { type Palette, useTheme } from '@/lib/theme';
import type { RecurringExpense } from '@/lib/types';

export default function RecurringScreen() {
  const { palette } = useTheme();
  const styles = makeStyles(palette);
  const sheetRef = useRef<AddRecurringSheetRef>(null);

  const recurring = useStore((s) => s.recurring);
  const categories = useStore((s) => s.categories);
  const updateRecurring = useStore((s) => s.updateRecurring);
  const deleteRecurring = useStore((s) => s.deleteRecurring);
  const runRecurringEngine = useStore((s) => s.runRecurringEngine);

  const handleToggleActive = async (rule: RecurringExpense, active: boolean) => {
    if (!active) {
      await updateRecurring(rule.id, { active });
      return;
    }
    // Skip the paused stretch instead of back-filling it; the engine then
    // logs today's occurrence, if there is one.
    await updateRecurring(rule.id, {
      active: true,
      lastGenerated: resumeCursor(rule, new Date()),
    });
    await runRecurringEngine();
  };

  const handleDelete = (id: string, label: string) => {
    Alert.alert(
      `Delete "${label}"?`,
      'Already generated expenses will remain.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => deleteRecurring(id),
        },
      ],
    );
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScreenHeader title="Recurring" />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
      >
        {recurring.length === 0 ? (
          <EmptyState
            icon="repeat"
            title="No recurring expenses yet"
            hint="Rent, subscriptions, EMIs — set them once and they’ll log themselves."
          />
        ) : (
          recurring.map((r) => {
            const cat = categories.find((c) => c.id === r.categoryId);
            return (
              <Card
                key={r.id}
                padding={14}
                radius={THEME.radius.lg}
                elevation="sm"
                style={styles.card}
              >
                <View style={styles.row}>
                  {cat ? (
                    <IconCircle
                      name={categoryIcon(cat)}
                      color={categoryColor(cat)}
                      size={36}
                    />
                  ) : (
                    <View style={styles.placeholder} />
                  )}
                  <View style={styles.rowText}>
                    <Text style={styles.merchant}>{r.merchant}</Text>
                    <Text style={styles.meta}>
                      {formatINR(r.amount)} · {describeFrequency(r)}
                    </Text>
                    {r.lastGenerated ? (
                      <Text style={styles.lastGen}>
                        Last generated {fmtDate(r.lastGenerated)}
                      </Text>
                    ) : (
                      <Text style={styles.lastGen}>Not generated yet</Text>
                    )}
                  </View>
                  <Toggle
                    value={r.active}
                    onChange={(v) => void handleToggleActive(r, v)}
                    accessibilityLabel={`${r.active ? 'Disable' : 'Enable'} ${r.merchant}`}
                  />
                </View>
                <View style={styles.rowFooter}>
                  <Button
                    label="Delete"
                    variant="danger"
                    size="sm"
                    onPress={() => handleDelete(r.id, r.merchant)}
                  />
                </View>
              </Card>
            );
          })
        )}

        <Button
          label="+ Add recurring expense"
          variant="secondary"
          onPress={() => sheetRef.current?.open()}
          fullWidth
        />
      </ScrollView>

      <AddRecurringSheet ref={sheetRef} />
    </SafeAreaView>
  );
}

function makeStyles(palette: Palette) {
  return StyleSheet.create({
    safe: {
      flex: 1,
      backgroundColor: palette.bg,
    },
    scroll: {
      flex: 1,
    },
    scrollContent: {
      padding: THEME.space.lg,
      gap: THEME.space.lg,
      paddingBottom: 60,
    },
    card: {
      gap: 10,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    placeholder: {
      width: 36,
      height: 36,
      borderRadius: 10,
      backgroundColor: palette.surfaceAlt,
    },
    rowText: {
      flex: 1,
    },
    merchant: {
      fontFamily: 'Inter_600SemiBold',
      fontSize: 15,
      color: palette.ink,
    },
    meta: {
      fontFamily: 'Inter_500Medium',
      fontSize: 12,
      color: palette.inkMuted,
      marginTop: 2,
    },
    lastGen: {
      fontFamily: 'Inter_400Regular',
      fontSize: 11,
      color: palette.inkSoft,
      marginTop: 2,
    },
    rowFooter: {
      flexDirection: 'row',
      justifyContent: 'flex-end',
    },
  });
}
