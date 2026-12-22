import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { DonutChart } from '@/components/dashboard/charts/DonutChart';
import { LineChart } from '@/components/dashboard/charts/LineChart';
import { RangePicker, RANGE_DAYS, type RangeKey } from '@/components/reports/RangePicker';
import { Card } from '@/components/ui/Card';
import { IconCircle } from '@/components/ui/IconCircle';
import { EmptyState } from '@/components/ui/EmptyState';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { SectionTitle } from '@/components/ui/SectionTitle';
import {
  categoryColor,
  categoryIcon,
} from '@/components/ui/categoryVisuals';
import { THEME } from '@/constants/theme';
import {
  monthlyTotalsAsDaily,
  topCategoryBuckets,
} from '@/lib/domain/charts';
import { formatINR } from '@/lib/domain/currency';
import { avgDayCount } from '@/lib/domain/spend';
import { toISODate } from '@/lib/domain/dates';
import { useStore } from '@/lib/store';
import { type Palette, useTheme } from '@/lib/theme';
import type { Category } from '@/lib/types';

const isoDaysAgo = (n: number): string => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return toISODate(d);
};
const isoToday = (): string => toISODate(new Date());

// Spoken with the totals and the chart: RangePicker shows only "7d", "30d"…
const RANGE_NAMES: Record<RangeKey, string> = {
  '7d': 'Last 7 days',
  '30d': 'Last 30 days',
  '3m': 'Last 3 months',
  '6m': 'Last 6 months',
  '12m': 'Last 12 months',
};

export default function ReportsScreen() {
  const { palette } = useTheme();
  const styles = makeStyles(palette);
  const [range, setRange] = useState<RangeKey>('30d');

  const expenses = useStore((s) => s.expenses);
  const categories = useStore((s) => s.categories);

  const categoriesById = useMemo<Map<string, Category>>(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories],
  );

  const days = RANGE_DAYS[range];
  const start = isoDaysAgo(days - 1);
  const end = isoToday();

  // Reports aggregate confirmed spend only — pending detections shouldn't
  // skew totals, averages, or category breakdowns.
  const confirmedExpenses = useMemo(
    () => expenses.filter((e) => e.status === 'confirmed'),
    [expenses],
  );

  const inRange = useMemo(
    () =>
      confirmedExpenses.filter(
        (e) => e.type === 'expense' && e.date >= start && e.date <= end,
      ),
    [confirmedExpenses, start, end],
  );

  const total = useMemo(
    () => inRange.reduce((sum, e) => sum + e.amount, 0),
    [inRange],
  );

  const avgPerDay = total / avgDayCount(days, confirmedExpenses);

  const buckets = useMemo(
    () => topCategoryBuckets(inRange, categoriesById, 999),
    [inRange, categoriesById],
  );

  const monthlyData = useMemo(
    () => monthlyTotalsAsDaily(confirmedExpenses, 6),
    [confirmedExpenses],
  );
  const sixMonthTotal = monthlyData.reduce((sum, d) => sum + d.amount, 0);
  const rangeName = RANGE_NAMES[range];

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScreenHeader title="Reports" />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
      >
        <RangePicker value={range} onChange={setRange} />

        <Card padding={20} radius={THEME.radius.lg} elevation="sm">
          <View
            style={styles.summaryRow}
            accessible
            accessibilityLabel={`${rangeName}: ${formatINR(total)} spent, ${formatINR(Math.round(avgPerDay))} per day on average.`}
          >
            <View style={styles.summaryItem}>
              <Text style={styles.summaryLabel}>Total</Text>
              <Text style={styles.summaryAmount}>{formatINR(total)}</Text>
            </View>
            <View style={styles.summaryDivider} />
            <View style={styles.summaryItem}>
              <Text style={styles.summaryLabel}>Avg per day</Text>
              <Text style={styles.summaryAmount}>
                {formatINR(Math.round(avgPerDay))}
              </Text>
            </View>
          </View>
        </Card>

        <Section title="By category">
          <Card padding={16} radius={THEME.radius.lg} elevation="sm">
            {buckets.length > 0 ? (
              <View
                accessible
                accessibilityLabel={`Spending by category, ${rangeName.toLowerCase()}: ${formatINR(total)} in total, most on ${buckets[0].name}.`}
              >
                <DonutChart buckets={buckets.slice(0, 6)} total={total} />
              </View>
            ) : (
              <EmptyState icon="trend" title="No spending in this range yet" />
            )}
          </Card>
        </Section>

        {buckets.length > 0 ? (
          <Section title="Breakdown">
            <Card padding={4} radius={THEME.radius.lg} elevation="sm">
              {buckets.map((b, i) => {
                const cat = categoriesById.get(b.categoryId);
                const percentage = total > 0 ? (b.amount / total) * 100 : 0;
                return (
                  <View
                    key={b.categoryId}
                    style={[
                      styles.bucketRow,
                      i === buckets.length - 1 && styles.bucketRowLast,
                    ]}
                  >
                    {cat ? (
                      <IconCircle
                        name={categoryIcon(cat)}
                        color={categoryColor(cat)}
                        size={28}
                      />
                    ) : (
                      <View style={styles.swatch} />
                    )}
                    <View style={styles.bucketText}>
                      <Text style={styles.bucketName}>{b.name}</Text>
                      <Text style={styles.bucketPct}>
                        {percentage.toFixed(1)}%
                      </Text>
                    </View>
                    <Text style={styles.bucketAmount}>
                      {formatINR(b.amount)}
                    </Text>
                  </View>
                );
              })}
            </Card>
          </Section>
        ) : null}

        <Section title="Last 6 months">
          <Card padding={16} radius={THEME.radius.lg} elevation="sm">
            <View
              accessible
              accessibilityLabel={`Monthly spending for the last 6 months, ${formatINR(sixMonthTotal)} in total.`}
            >
              <LineChart data={monthlyData} height={120} />
            </View>
          </Card>
        </Section>
      </ScrollView>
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
    scroll: {
      flex: 1,
    },
    scrollContent: {
      padding: THEME.space.lg,
      gap: THEME.space.lg,
      paddingBottom: 60,
    },
    summaryRow: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    summaryItem: {
      flex: 1,
      gap: 4,
    },
    summaryDivider: {
      width: 1,
      height: 36,
      backgroundColor: palette.border,
      marginHorizontal: 8,
    },
    summaryLabel: {
      fontFamily: 'Inter_600SemiBold',
      fontSize: 10,
      letterSpacing: 0.6,
      textTransform: 'uppercase',
      color: palette.inkMuted,
    },
    summaryAmount: {
      fontFamily: 'DMSerifDisplay_400Regular',
      fontSize: 24,
      color: palette.ink,
      letterSpacing: -0.4,
    },
    bucketRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      paddingHorizontal: 10,
      paddingVertical: 10,
      borderBottomWidth: 1,
      borderBottomColor: palette.border,
    },
    bucketRowLast: {
      borderBottomWidth: 0,
    },
    swatch: {
      width: 28,
      height: 28,
      borderRadius: 8,
      backgroundColor: palette.surfaceAlt,
    },
    bucketText: {
      flex: 1,
    },
    bucketName: {
      fontFamily: 'Inter_500Medium',
      fontSize: 14,
      color: palette.ink,
    },
    bucketPct: {
      fontFamily: 'Inter_400Regular',
      fontSize: 11,
      color: palette.inkMuted,
      marginTop: 1,
    },
    bucketAmount: {
      fontFamily: 'Inter_600SemiBold',
      fontSize: 14,
      color: palette.ink,
      fontVariant: ['tabular-nums'],
    },
  });
}
