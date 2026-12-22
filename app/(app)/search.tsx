import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  AddTxnSheet,
  type AddTxnSheetRef,
} from '@/components/addTxn/AddTxnSheet';
import { DateGroupHeader } from '@/components/dashboard/DateGroupHeader';
import { TxnRow } from '@/components/dashboard/TxnRow';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { PIcon } from '@/components/ui/PIcon';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { THEME } from '@/constants/theme';
import { ExpensesRepo } from '@/lib/db/repositories';
import { groupByDate } from '@/lib/domain/dates';
import { useStore } from '@/lib/store';
import { type Palette, useTheme } from '@/lib/theme';
import type { Category, Expense } from '@/lib/types';

// Must match `LIMIT 200` in the search query in lib/db/repositories/expenses.ts.
const SEARCH_LIMIT = 200;

export default function SearchScreen() {
  const { palette } = useTheme();
  const styles = makeStyles(palette);
  const inputRef = useRef<TextInput>(null);
  const sheetRef = useRef<AddTxnSheetRef>(null);

  const [query, setQuery] = useState('');
  const [matches, setMatches] = useState<Expense[]>([]);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);

  const categories = useStore((s) => s.categories);
  const density = useStore((s) => s.settings.density);
  const deleteExpense = useStore((s) => s.deleteExpense);
  const storeExpenses = useStore((s) => s.expenses);

  // Live rows by id: edits made through the sheet show without re-searching.
  const liveById = useMemo(
    () => new Map(storeExpenses.map((e) => [e.id, e])),
    [storeExpenses],
  );
  const results = useMemo(() => {
    const out: Expense[] = [];
    for (const m of matches) {
      const live = liveById.get(m.id);
      if (live && live.status === 'confirmed') out.push(live);
    }
    return out;
  }, [matches, liveById]);

  const categoriesById = useMemo<Map<string, Category>>(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories],
  );

  // Autofocus the input shortly after mount (gives the screen time to settle)
  useEffect(() => {
    const timer = setTimeout(() => inputRef.current?.focus(), 200);
    return () => clearTimeout(timer);
  }, []);

  // Debounced search — 200ms after the user stops typing
  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setMatches([]);
      setSearching(false);
      setError(null);
      return;
    }
    let cancelled = false;
    setSearching(true);
    setError(null);
    const timer = setTimeout(() => {
      ExpensesRepo.search(trimmed)
        .then((rows) => {
          if (!cancelled) setMatches(rows);
        })
        .catch(() => {
          if (!cancelled) {
            setMatches([]);
            setError('Search failed. Please try again.');
          }
        })
        .finally(() => {
          if (!cancelled) setSearching(false);
        });
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, retry]);

  const groups = useMemo(() => groupByDate(results), [results]);

  const handleTxnPress = (expense: Expense) => {
    sheetRef.current?.openEdit(expense);
  };

  const handleTxnDelete = (expense: Expense) => {
    Alert.alert('Delete this transaction?', 'This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          // The store drops the row, so it leaves the results too.
          deleteExpense(expense.id).catch(() => {
            Alert.alert('Could not delete', 'Please try again.');
          });
        },
      },
    ]);
  };

  const trimmed = query.trim();
  const isEmpty = !trimmed;
  const noResults =
    trimmed && !searching && !error && results.length === 0;

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScreenHeader>
        <View style={styles.searchBox}>
          <PIcon
            name="search"
            size={16}
            color={palette.inkMuted}
            strokeWidth={2}
          />
          <TextInput
            ref={inputRef}
            placeholder="Search transactions"
            placeholderTextColor={palette.inkSoft}
            value={query}
            onChangeText={setQuery}
            style={styles.input}
            returnKeyType="search"
            autoCorrect={false}
            autoCapitalize="none"
          />
          {query ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Clear search"
              style={styles.clearBtn}
              onPress={() => setQuery('')}
            >
              <PIcon
                name="close"
                size={16}
                color={palette.inkSoft}
                strokeWidth={2}
              />
            </Pressable>
          ) : null}
        </View>
      </ScreenHeader>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        keyboardDismissMode="on-drag"
      >
        {isEmpty ? (
          <EmptyState
            icon="search"
            title="Search your transactions"
            hint="Type a merchant or note to find matching transactions."
          />
        ) : error ? (
          <EmptyState
            icon="close"
            title="Search failed"
            hint="Please try again."
            action={{ label: 'Try again', onPress: () => setRetry((n) => n + 1) }}
          />
        ) : noResults ? (
          <EmptyState
            icon="search"
            title="No matches"
            hint={`Nothing found for “${trimmed}”.`}
          />
        ) : (
          <View style={styles.resultsWrap}>
            <Text style={styles.resultsCount}>
              {searching
                ? 'Searching…'
                : `${results.length} ${results.length === 1 ? 'result' : 'results'}`}
            </Text>
            {Array.from(groups.entries()).map(([date, rows]) => {
              const dailyTotal = rows.reduce(
                (sum, e) => sum + (e.type === 'expense' ? e.amount : 0),
                0,
              );
              return (
                <Card
                  key={date}
                  padding={0}
                  radius={THEME.radius.lg}
                  elevation="sm"
                  style={styles.groupCard}
                >
                  <DateGroupHeader date={date} dailyTotal={dailyTotal} />
                  {rows.map((expense, i) => (
                    <TxnRow
                      key={expense.id}
                      expense={expense}
                      category={categoriesById.get(expense.categoryId)}
                      density={density}
                      isLast={i === rows.length - 1}
                      onPress={handleTxnPress}
                      onDelete={handleTxnDelete}
                    />
                  ))}
                </Card>
              );
            })}
            {!searching && matches.length >= SEARCH_LIMIT ? (
              <Text style={styles.resultsCount}>
                Showing the first {SEARCH_LIMIT} transactions.
              </Text>
            ) : null}
            {searching ? (
              <View style={styles.searchingIndicator}>
                <ActivityIndicator color={palette.inkMuted} />
              </View>
            ) : null}
          </View>
        )}
      </ScrollView>

      <AddTxnSheet ref={sheetRef} />
    </SafeAreaView>
  );
}

function makeStyles(palette: Palette) {
  return StyleSheet.create({
    safe: {
      flex: 1,
      backgroundColor: palette.bg,
    },
    searchBox: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: THEME.space.sm,
      marginRight: THEME.space.sm,
      paddingHorizontal: THEME.space.md,
      paddingVertical: 10,
      borderRadius: THEME.radius.lg,
      backgroundColor: palette.surfaceAlt,
      borderWidth: 1,
      borderColor: palette.border,
    },
    clearBtn: {
      width: 48,
      height: 48,
      margin: -14,
      alignItems: 'center',
      justifyContent: 'center',
    },
    input: {
      flex: 1,
      fontFamily: 'Inter_500Medium',
      fontSize: 14,
      color: palette.ink,
      padding: 0,
    },
    scroll: {
      flex: 1,
    },
    scrollContent: {
      padding: THEME.space.lg,
      paddingBottom: 80,
      gap: THEME.space.lg,
    },
    resultsWrap: {
      gap: 12,
    },
    resultsCount: {
      fontFamily: 'Inter_500Medium',
      fontSize: 12,
      color: palette.inkMuted,
      paddingHorizontal: 4,
    },
    groupCard: {
      overflow: 'hidden',
    },
    searchingIndicator: {
      paddingVertical: 16,
      alignItems: 'center',
    },
  });
}
