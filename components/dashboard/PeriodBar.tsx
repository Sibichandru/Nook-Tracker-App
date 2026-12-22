import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { useStore } from '@/lib/store';
import type { Period } from '@/lib/types';

// 'custom' remains a valid Period for filters and the reports range picker,
// but the dashboard period switcher is intentionally limited to the four
// canonical windows.
const PERIODS: { value: Period; label: string }[] = [
  { value: 'day', label: 'Day' },
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
  { value: 'year', label: 'Year' },
];

export function PeriodBar() {
  const activePeriod = useStore((s) => s.ui.activePeriod);
  const setActivePeriod = useStore((s) => s.setActivePeriod);

  return (
    <SegmentedControl
      options={PERIODS}
      value={activePeriod}
      onChange={setActivePeriod}
      accessibilityLabel="Period"
    />
  );
}
