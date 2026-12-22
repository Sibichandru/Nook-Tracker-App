import { useMemo, useRef } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  BudgetEditor,
  type BudgetEditorRef,
} from '@/components/budgets/BudgetEditor';
import { Card } from '@/components/ui/Card';
import { IconCircle } from '@/components/ui/IconCircle';
import { PIcon } from '@/components/ui/PIcon';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { SectionTitle } from '@/components/ui/SectionTitle';
import {
  categoryColor,
  categoryIcon,
} from '@/components/ui/categoryVisuals';
import { THEME } from '@/constants/theme';
import { formatINR } from '@/lib/domain/currency';
import { monthSpendByCategory } from '@/lib/domain/spend';
import { useStore } from '@/lib/store';
import { type Palette, useTheme } from '@/lib/theme';

export default function BudgetsScreen() {
  const { palette } = useTheme();
  const styles = makeStyles(palette);
  const editorRef = useRef<BudgetEditorRef>(null);

  const categories = useStore((s) => s.categories);
  const budgets = useStore((s) => s.budgets);
  const expenses = useStore((s) => s.expenses);
  const spentByCat = useMemo(() => monthSpendByCategory(expenses), [expenses]);

  const overall = budgets.find((b) => b.type === 'overall') ?? null;

  const handleEditOverall = () =>
    editorRef.current?.open({ type: 'overall', categoryId: null }, overall);

  const handleEditCategory = (categoryId: string) => {
    const existing =
      budgets.find(
        (b) => b.type === 'category' && b.categoryId === categoryId,
      ) ?? null;
    editorRef.current?.open({ type: 'category', categoryId }, existing);
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScreenHeader title="Budgets" />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
      >
        <Section title="Overall">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Edit overall budget"
            onPress={handleEditOverall}
            style={({ pressed }) => [styles.row, pressed && styles.pressed]}
          >
            <View style={styles.rowMain}>
              <Text style={styles.label}>Monthly budget</Text>
              <Text style={styles.amount}>
                {overall ? formatINR(overall.amount) : 'Tap to set'}
              </Text>
            </View>
            <PIcon
              name="chevron"
              size={18}
              color={palette.inkSoft}
              strokeWidth={2}
            />
          </Pressable>
        </Section>

        <Section title="Per category">
          {categories.map((c) => {
            const b = budgets.find(
              (bd) => bd.type === 'category' && bd.categoryId === c.id,
            );
            const spent = spentByCat.get(c.id) ?? 0;
            const over = !!b && spent > b.amount;
            return (
              <Pressable
                key={c.id}
                accessibilityRole="button"
                accessibilityLabel={`Edit ${c.name} budget`}
                onPress={() => handleEditCategory(c.id)}
                style={({ pressed }) => [
                  styles.row,
                  pressed && styles.pressed,
                ]}
              >
                <View style={styles.rowLeft}>
                  <IconCircle
                    name={categoryIcon(c)}
                    color={categoryColor(c)}
                    size={28}
                  />
                  <View style={styles.rowMain}>
                    <Text style={styles.label}>{c.name}</Text>
                    {b ? (
                      <>
                        <Text style={[styles.spent, over && styles.spentOver]}>
                          {formatINR(spent)} of {formatINR(b.amount)} this month
                        </Text>
                        <View style={styles.bar}>
                          <View
                            style={[
                              styles.barFill,
                              {
                                width: `${Math.min(100, (spent / b.amount) * 100)}%`,
                                backgroundColor: over
                                  ? palette.negative
                                  : palette.positive,
                              },
                            ]}
                          />
                        </View>
                      </>
                    ) : null}
                  </View>
                </View>
                <View style={styles.rowRight}>
                  <Text style={[styles.amount, !b && styles.amountEmpty]}>
                    {b ? formatINR(b.amount) : '—'}
                  </Text>
                  <PIcon
                    name="chevron"
                    size={16}
                    color={palette.inkSoft}
                    strokeWidth={2}
                  />
                </View>
              </Pressable>
            );
          })}
        </Section>
      </ScrollView>

      <BudgetEditor ref={editorRef} />
    </SafeAreaView>
  );
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <View style={{ gap: THEME.space.sm }}>
      <SectionTitle>{title}</SectionTitle>
      <Card padding={4} radius={THEME.radius.lg} elevation="sm">
        <View>{children}</View>
      </Card>
    </View>
  );
}

function makeStyles(palette: Palette) {
  return StyleSheet.create({
    safe: {
      flex: 1,
      backgroundColor: palette.bg,
    },
    pressed: {
      opacity: 0.7,
    },
    scroll: {
      flex: 1,
    },
    scrollContent: {
      padding: THEME.space.lg,
      gap: THEME.space.lg,
      paddingBottom: 60,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 12,
      paddingVertical: 12,
      borderRadius: 10,
    },
    rowMain: {
      flex: 1,
      gap: 2,
    },
    rowLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      flex: 1,
    },
    rowRight: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    label: {
      fontFamily: 'Inter_500Medium',
      fontSize: 14,
      color: palette.ink,
    },
    amount: {
      fontFamily: 'Inter_600SemiBold',
      fontSize: 14,
      color: palette.ink,
      fontVariant: ['tabular-nums'],
    },
    spent: {
      fontFamily: 'Inter_400Regular',
      fontSize: 12,
      color: palette.inkMuted,
    },
    spentOver: {
      color: palette.negative,
    },
    bar: {
      height: 4,
      borderRadius: 2,
      backgroundColor: palette.surfaceAlt,
      overflow: 'hidden',
      marginTop: 2,
    },
    barFill: {
      height: 4,
      borderRadius: 2,
    },
    amountEmpty: {
      color: palette.inkSoft,
      fontFamily: 'Inter_400Regular',
    },
  });
}
