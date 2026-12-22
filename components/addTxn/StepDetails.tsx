import DateTimePicker, {
  type DateTimePickerEvent,
} from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { FieldLabel } from '@/components/ui/FieldLabel';
import { PIcon } from '@/components/ui/PIcon';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { TextField } from '@/components/ui/TextField';
import { fmtDate, fmtDay, fmtTime, toISODate } from '@/lib/domain/dates';
import type { TransactionDraft } from '@/lib/domain/transactionDraft';
import { type Palette, useTheme } from '@/lib/theme';
import type { PaymentMethod } from '@/lib/types';

import { parseTags } from './parseTags';

type StepDetailsProps = {
  draft: TransactionDraft;
  onPatch: (patch: Partial<TransactionDraft>) => void;
  /** Set in edit/review mode; when provided, renders a destructive button */
  onDelete?: () => void;
  /** Label for the destructive button (defaults to "Delete transaction") */
  deleteLabel?: string;
};

// Same formatters as the lists: "Today, 2:05 pm", "Wed, 22 Apr, 2:05 pm";
// another year adds it: "22 Dec 2025, 2:05 pm" (but 31 Dec on 1 Jan is "Yesterday").
const formatDateTime = (date: string, time: string): string => {
  const day = fmtDay(date);
  const keepDay =
    day === 'Today' ||
    day === 'Yesterday' ||
    date.startsWith(`${new Date().getFullYear()}-`);
  return `${keepDay ? day : fmtDate(date)}, ${fmtTime(time)}`;
};

export function StepDetails({
  draft,
  onPatch,
  onDelete,
  deleteLabel = 'Delete transaction',
}: StepDetailsProps) {
  const { palette } = useTheme();
  const styles = makeStyles(palette);
  const [tagInput, setTagInput] = useState(draft.tags.join(', '));
  const [pickerMode, setPickerMode] = useState<'idle' | 'date' | 'time'>('idle');

  const currentDateTime = new Date(`${draft.date}T${draft.time}:00`);
  const dateTimeText = formatDateTime(draft.date, draft.time);

  const handleDateTimePress = () => setPickerMode('date');

  const handleDateChange = (e: DateTimePickerEvent, d?: Date) => {
    if (e.type === 'set' && d) {
      onPatch({ date: toISODate(d) });
      setPickerMode('time');
    } else {
      setPickerMode('idle');
    }
  };

  const handleTimeChange = (e: DateTimePickerEvent, d?: Date) => {
    if (e.type === 'set' && d) {
      const hh = d.getHours().toString().padStart(2, '0');
      const mm = d.getMinutes().toString().padStart(2, '0');
      onPatch({ time: `${hh}:${mm}` });
    }
    setPickerMode('idle');
  };

  return (
    <View style={styles.container}>
      <TextField
        label="Merchant"
        placeholder="e.g. Swiggy, Uber, Apollo"
        value={draft.merchant ?? ''}
        onChangeText={(s) => onPatch({ merchant: s || null })}
      />

      {/* Label above the box, like the text fields around it. */}
      <View style={styles.fieldGroup}>
        <FieldLabel importantForAccessibility="no">Date & time</FieldLabel>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Date & time: ${dateTimeText}`}
          onPress={handleDateTimePress}
          style={({ pressed }) => [styles.box, pressed && styles.pressed]}
        >
          <PIcon
            name="calendar"
            size={18}
            color={palette.inkMuted}
            strokeWidth={2}
          />
          <Text style={styles.boxText} numberOfLines={1}>
            {dateTimeText}
          </Text>
        </Pressable>
      </View>

      <View style={styles.fieldGroup}>
        <FieldLabel>Payment method</FieldLabel>
        <SegmentedControl
          options={[
            { value: 'cash', label: 'Cash' },
            { value: 'card', label: 'Card' },
            { value: 'upi', label: 'UPI' },
            { value: 'bank', label: 'Bank' },
          ]}
          value={draft.paymentMethod}
          onChange={(v: PaymentMethod) => onPatch({ paymentMethod: v })}
        />
      </View>

      {/* Raw text stays as typed; the parsed tags reach the draft on every
          change, so Save never misses the last edit. */}
      <TextField
        label="Tags, separated by commas"
        placeholder="lunch, work, recurring"
        value={tagInput}
        onChangeText={(s) => {
          setTagInput(s);
          onPatch({ tags: parseTags(s) });
        }}
      />

      <TextField
        label="Note"
        placeholder="Optional note"
        value={draft.note ?? ''}
        onChangeText={(s) => onPatch({ note: s || null })}
        style={styles.multiline}
        multiline
        numberOfLines={3}
      />

      {onDelete ? (
        <Button
          label={deleteLabel}
          variant="danger"
          fullWidth
          onPress={onDelete}
        />
      ) : null}

      {pickerMode === 'date' ? (
        <DateTimePicker
          mode="date"
          value={currentDateTime}
          onChange={handleDateChange}
        />
      ) : null}
      {pickerMode === 'time' ? (
        <DateTimePicker
          mode="time"
          value={currentDateTime}
          onChange={handleTimeChange}
        />
      ) : null}
    </View>
  );
}

function makeStyles(palette: Palette) {
  return StyleSheet.create({
    container: {
      gap: 12,
    },
    // Matches TextField's label gap.
    fieldGroup: {
      gap: 6,
    },
    // TextField's input box, as a button.
    box: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      minHeight: 48,
      backgroundColor: palette.surfaceAlt,
      borderWidth: 1,
      borderColor: palette.border,
      borderRadius: 12,
      paddingHorizontal: 14,
      paddingVertical: 12,
    },
    pressed: {
      opacity: 0.7,
    },
    boxText: {
      flex: 1,
      fontFamily: 'Inter_500Medium',
      fontSize: 14,
      color: palette.ink,
    },
    multiline: {
      minHeight: 70,
      textAlignVertical: 'top',
    },
  });
}
