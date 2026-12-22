import { forwardRef, type RefObject } from 'react';
import { ScrollView, StyleSheet } from 'react-native';

import { Chip } from '@/components/ui/Chip';
import { countSheetFilters } from '@/lib/domain/filters';
import { useStore } from '@/lib/store';
import { useTheme } from '@/lib/theme';

import { type FilterSheetRef } from './FilterSheet';

type FilterChipsProps = {
  filterSheetRef: RefObject<FilterSheetRef | null>;
};

/**
 * Horizontally scrollable row of category filter chips. The leading "Filters"
 * chip opens the full filter sheet. Tapping a category chip sets
 * `ui.activeCategoryFilter`, which narrows the dashboard's transactions list.
 */
export const FilterChips = forwardRef<ScrollView, FilterChipsProps>(
  function FilterChips({ filterSheetRef }, ref) {
    const { accent } = useTheme();
    const categories = useStore((s) => s.categories);
    const activeFilter = useStore((s) => s.ui.activeCategoryFilter);
    const setActiveCategoryFilter = useStore(
      (s) => s.setActiveCategoryFilter,
    );
    const filters = useStore((s) => s.filters);
    const activePeriod = useStore((s) => s.ui.activePeriod);
    const sheetCount = countSheetFilters(filters, activePeriod);

    return (
      <ScrollView
        ref={ref}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
      >
        <Chip
          label={sheetCount > 0 ? `Filters · ${sheetCount}` : 'Filters'}
          active={sheetCount > 0}
          icon="filter"
          // Active: Chip's own on-fill colour.
          iconColor={sheetCount > 0 ? undefined : accent.ink}
          onPress={() => filterSheetRef.current?.open()}
        />
        <Chip
          label="All"
          active={activeFilter === null && sheetCount === 0}
          onPress={() => setActiveCategoryFilter(null)}
        />
        {categories.map((c) => (
          <Chip
            key={c.id}
            label={c.name}
            active={activeFilter === c.id}
            onPress={() => setActiveCategoryFilter(c.id)}
          />
        ))}
      </ScrollView>
    );
  },
);

const styles = StyleSheet.create({
  row: {
    gap: 6,
    paddingHorizontal: 4,
    paddingVertical: 4,
  },
});
