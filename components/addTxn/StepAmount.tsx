import { BottomSheetTextInput } from '@gorhom/bottom-sheet';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, type TextInput, View } from 'react-native';

import { Chip } from '@/components/ui/Chip';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { formatINR, sanitizeAmountText } from '@/lib/domain/currency';
import { type Palette, useTheme } from '@/lib/theme';
import type { TxnType } from '@/lib/types';

const WHOLE = new Intl.NumberFormat('en-IN');
const QUICK_AMOUNTS = [50, 100, 500, 1000];

type StepAmountProps = {
  amount: number;
  type: TxnType;
  error?: string;
  onAmountChange: (n: number) => void;
  onTypeChange: (t: TxnType) => void;
};

export function StepAmount({
  amount,
  type,
  error,
  onAmountChange,
  onTypeChange,
}: StepAmountProps) {
  const { palette } = useTheme();
  const styles = makeStyles(palette);
  const inputRef = useRef<TextInput>(null);
  const [text, setText] = useState(amount === 0 ? '' : String(amount));

  // Chips and edit-open change `amount` from outside; typing keeps them equal.
  useEffect(() => {
    if (amount !== (parseFloat(text) || 0)) {
      setText(amount === 0 ? '' : String(amount));
    }
  }, [amount]); // eslint-disable-line react-hooks/exhaustive-deps

  const isIncome = type === 'income';
  const amountColor = isIncome ? palette.positive : palette.ink;
  const whole = Math.floor(amount);
  const wholeStr = WHOLE.format(whole);
  const decimalCents = Math.round((amount - whole) * 100);
  const decimalStr = `.${decimalCents.toString().padStart(2, '0')}`;

  const focusInput = () => inputRef.current?.focus();

  return (
    <View style={styles.container}>
      <View style={styles.toggleWrap}>
        <SegmentedControl
          options={[
            { value: 'expense', label: 'Expense' },
            { value: 'income', label: 'Income' },
          ]}
          value={type}
          onChange={onTypeChange}
        />
      </View>

      <Pressable onPress={focusInput} style={styles.amountDisplay}>
        <Text style={styles.amountLabel}>AMOUNT</Text>
        <View style={styles.amountRow}>
          <Text
            style={[styles.amountText, { color: amountColor }]}
            numberOfLines={1}
            adjustsFontSizeToFit
            maxFontSizeMultiplier={1.3}
          >
            ₹{wholeStr}
          </Text>
          <Text style={[styles.amountDecimals, { color: palette.inkSoft }]}>
            {decimalStr}
          </Text>
        </View>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <Text style={styles.tapHint}>
          {amount === 0 ? 'Tap to enter amount' : 'Tap to edit'}
        </Text>
      </Pressable>

      <BottomSheetTextInput
        // @ts-expect-error -- gorhom's BottomSheetTextInput forwards the ref
        // but doesn't propagate the TextInput type in its public API.
        ref={inputRef}
        keyboardType="decimal-pad"
        value={text}
        onChangeText={(s) => {
          const cleaned = sanitizeAmountText(s);
          setText(cleaned);
          onAmountChange(parseFloat(cleaned) || 0);
        }}
        style={styles.hiddenInput}
        accessibilityLabel="Amount"
      />

      <View style={styles.quickRow}>
        {QUICK_AMOUNTS.map((q) => (
          <Chip
            key={q}
            label={`+${formatINR(q)}`}
            onPress={() => onAmountChange(amount + q)}
          />
        ))}
      </View>
    </View>
  );
}

function makeStyles(palette: Palette) {
  return StyleSheet.create({
    container: {
      gap: 24,
      paddingTop: 8,
    },
    toggleWrap: {
      maxWidth: 260,
      alignSelf: 'center',
      width: '100%',
    },
    amountDisplay: {
      alignItems: 'center',
      gap: 6,
    },
    amountLabel: {
      fontFamily: 'Inter_600SemiBold',
      fontSize: 11,
      letterSpacing: 0.6,
      color: palette.inkMuted,
    },
    amountRow: {
      flexDirection: 'row',
      alignItems: 'baseline',
      maxWidth: '100%',
    },
    amountText: {
      fontFamily: 'DMSerifDisplay_400Regular',
      fontSize: 52,
      flexShrink: 1,
      letterSpacing: -1.2,
      fontVariant: ['tabular-nums'],
    },
    amountDecimals: {
      fontFamily: 'DMSerifDisplay_400Regular',
      fontSize: 28,
      fontVariant: ['tabular-nums'],
    },
    tapHint: {
      fontFamily: 'Inter_400Regular',
      fontSize: 12,
      color: palette.inkSoft,
    },
    error: {
      fontFamily: 'Inter_500Medium',
      fontSize: 12,
      color: palette.negative,
    },
    hiddenInput: {
      position: 'absolute',
      width: 0,
      height: 0,
      opacity: 0,
    },
    quickRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      justifyContent: 'center',
    },
  });
}
