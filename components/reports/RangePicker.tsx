import { SegmentedControl } from '@/components/ui/SegmentedControl';

export type RangeKey = '7d' | '30d' | '3m' | '6m' | '12m';

/** Spoken for each option, and with the totals and chart on Reports. */
export const RANGE_NAMES: Record<RangeKey, string> = {
  '7d': 'Last 7 days',
  '30d': 'Last 30 days',
  '3m': 'Last 3 months',
  '6m': 'Last 6 months',
  '12m': 'Last 12 months',
};

const OPTIONS = (['7d', '30d', '3m', '6m', '12m'] as const).map((value) => ({
  value,
  label: value,
  a11yLabel: RANGE_NAMES[value],
}));

export const RANGE_DAYS: Record<RangeKey, number> = {
  '7d': 7,
  '30d': 30,
  '3m': 90,
  '6m': 180,
  '12m': 365,
};

type RangePickerProps = {
  value: RangeKey;
  onChange: (v: RangeKey) => void;
};

export function RangePicker({ value, onChange }: RangePickerProps) {
  return (
    <SegmentedControl options={OPTIONS} value={value} onChange={onChange} />
  );
}
