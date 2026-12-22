import { endOfMonth } from 'date-fns/endOfMonth';
import { startOfMonth } from 'date-fns/startOfMonth';
import { type ReactNode, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Card } from '@/components/ui/Card';
import {
  dailyTotals,
  monthSpend,
  topCategoryBuckets,
} from '@/lib/domain/charts';
import { formatINR } from '@/lib/domain/currency';
import { parseISODate, toISODate } from '@/lib/domain/dates';
import { useStore } from '@/lib/store';
import { type Palette, useTheme } from '@/lib/theme';
import type { Category, ChartKind, Expense, Period } from '@/lib/types';

import { ChartDropdown } from './ChartDropdown';
import { BarChart } from './charts/BarChart';
import { BudgetRing } from './charts/BudgetRing';
import { DonutChart } from './charts/DonutChart';
import { LineChart } from './charts/LineChart';

type HeroCardProps = {
  label: string;
  total: number;
  /** Percentage change vs previous period, or null if previous period had no data */
  trendPct: number | null;
  /** Expenses already filtered for the active period (used by donut) */
  expenses: Expense[];
};

export function HeroCard({ label, total, trendPct, expenses }: HeroCardProps) {
  const { palette } = useTheme();
  const styles = makeStyles(palette);

  const activeChart = useStore((s) => s.ui.activeChart);
  const activePeriod = useStore((s) => s.ui.activePeriod);
  const setActiveChart = useStore((s) => s.setActiveChart);
  const allExpensesRaw = useStore((s) => s.expenses);
  const categories = useStore((s) => s.categories);
  const budgets = useStore((s) => s.budgets);
  const today = useStore((s) => s.ui.today);

  // Pending detections live in the tray and don't count toward charts.
  const allExpenses = useMemo(
    () => allExpensesRaw.filter((e) => e.status === 'confirmed'),
    [allExpensesRaw],
  );

  const categoriesById = useMemo<Map<string, Category>>(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories],
  );

  const overallBudget = useMemo(
    () => budgets.find((b) => b.type === 'overall') ?? null,
    [budgets],
  );

  const { node: chart, caption, summary } = useMemo(() => {
    const ref = parseISODate(today);
    return renderChart(
      activeChart,
      expenses,
      allExpenses,
      categoriesById,
      total,
      monthSpend(allExpenses, ref),
      overallBudget?.amount ?? 0,
      ref,
    );
  }, [
    activeChart,
    expenses,
    allExpenses,
    categoriesById,
    total,
    overallBudget,
    today,
  ]);

  const trendIsUp = trendPct !== null && trendPct > 0;
  const trendColor = trendIsUp ? palette.negative : palette.positive;
  const trendVs = TREND_VS[activePeriod];
  const trendPctText = Math.abs(trendPct ?? 0).toFixed(0);

  return (
    <Card style={styles.card} padding={20} radius={20} elevation="sm">
      <View style={styles.header}>
        <View style={styles.totalCol}>
          <Text style={styles.label}>{label}</Text>
          <Text style={styles.amount} numberOfLines={1} adjustsFontSizeToFit>
            {formatINR(total)}
          </Text>
          {trendPct !== null ? (
            <View
              style={styles.trend}
              accessible
              accessibilityLabel={`${trendIsUp ? 'Up' : 'Down'} ${trendPctText} percent ${trendVs}`}
            >
              <Text style={[styles.trendArrow, { color: trendColor }]}>
                {trendIsUp ? '↑' : '↓'}
              </Text>
              <Text style={[styles.trendText, { color: trendColor }]}>
                {trendPctText}% {trendVs}
              </Text>
            </View>
          ) : null}
        </View>
        <ChartDropdown value={activeChart} onChange={setActiveChart} />
      </View>
      <View accessible accessibilityLabel={summary}>
        {chart}
      </View>
      {caption ? <Text style={styles.caption}>{caption}</Text> : null}
    </Card>
  );
}

const TREND_VS: Record<Period, string> = {
  day: 'vs yesterday',
  week: 'vs last week',
  month: 'vs last month',
  year: 'vs last year',
  // previousRange('custom') is the previous calendar month.
  custom: 'vs last month',
};

type ChartView = {
  node: ReactNode;
  /** Says what the chart covers when it differs from the headline above it. */
  caption: string | null;
  /** One-sentence screen-reader summary. */
  summary: string;
};

function renderChart(
  kind: ChartKind,
  expensesInPeriod: Expense[],
  allExpenses: Expense[],
  categoriesById: Map<string, Category>,
  total: number,
  used: number,
  monthlyBudget: number,
  ref: Date,
): ChartView {
  switch (kind) {
    case 'bar': {
      // 24-day window regardless of active period
      // Bars ignore period and filters; the caption says so.
      const data = dailyTotals(allExpenses, 24, ref);
      const sum = data.reduce((a, d) => a + d.amount, 0);
      return {
        // ref is the store's `ui.today`, so the highlight moves with the day.
        node: <BarChart data={data} today={toISODate(ref)} />,
        caption: 'Last 24 days, all spending',
        summary: `Daily spending for the last 24 days, ${formatINR(sum)} in total.`,
      };
    }
    case 'donut': {
      const buckets = topCategoryBuckets(expensesInPeriod, categoriesById);
      return {
        node: <DonutChart buckets={buckets} total={total} />,
        caption: null,
        summary: `Spending by category, ${formatINR(total)} in total.`,
      };
    }
    case 'line': {
      const data = dailyTotals(allExpenses, 30, ref);
      // Pro-rate monthly budget to a daily target
      const daysInMonth =
        endOfMonth(ref).getDate() - startOfMonth(ref).getDate() + 1;
      const budgetPerDay =
        monthlyBudget > 0 ? monthlyBudget / daysInMonth : null;
      const sum = data.reduce((a, d) => a + d.amount, 0);
      return {
        node: <LineChart data={data} budgetPerDay={budgetPerDay} />,
        caption: 'Last 30 days, all spending',
        summary: `Spending trend for the last 30 days, ${formatINR(sum)} in total.`,
      };
    }
    case 'budget':
      return {
        node: <BudgetRing used={used} budget={monthlyBudget} />,
        caption: 'This month, all spending',
        summary:
          monthlyBudget > 0
            ? `${formatINR(used)} spent of a ${formatINR(monthlyBudget)} budget this month.`
            : `${formatINR(used)} spent this month. No budget set.`,
      };
  }
}

function makeStyles(palette: Palette) {
  return StyleSheet.create({
    card: {
      gap: 16,
    },
    header: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'flex-start',
      gap: 12,
    },
    // Shrinks so a long custom-range label wraps instead of pushing the chart
    // dropdown off a narrow phone.
    totalCol: {
      flexShrink: 1,
      gap: 4,
    },
    label: {
      fontFamily: 'Inter_500Medium',
      fontSize: 12,
      color: palette.inkMuted,
      letterSpacing: 0.4,
      textTransform: 'uppercase',
    },
    amount: {
      fontFamily: 'DMSerifDisplay_400Regular',
      fontSize: 38,
      color: palette.ink,
      letterSpacing: -0.8,
    },
    trend: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      marginTop: 2,
    },
    trendArrow: {
      fontFamily: 'Inter_700Bold',
      fontSize: 13,
    },
    caption: {
      fontFamily: 'Inter_400Regular',
      fontSize: 11.5,
      color: palette.inkMuted,
      marginTop: -8,
    },
    trendText: {
      fontFamily: 'Inter_600SemiBold',
      fontSize: 12.5,
    },
  });
}
