import {
  BottomSheetBackdrop,
  type BottomSheetBackdropProps,
  BottomSheetModal,
  BottomSheetScrollView,
} from '@gorhom/bottom-sheet';
import * as Haptics from 'expo-haptics';
import {
  forwardRef,
  useCallback,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Alert,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/Button';
import { SHEET_MAX_HEIGHT_RATIO, SheetHeader } from '@/components/ui/SheetHeader';
import { TextField } from '@/components/ui/TextField';
import { THEME } from '@/constants/theme';
import { sanitizeAmountText } from '@/lib/domain/currency';
import { useStore } from '@/lib/store';
import { type Palette, useTheme } from '@/lib/theme';
import type { Budget } from '@/lib/types';
import { useBusy } from '@/lib/useBusy';

export type BudgetTarget =
  | { type: 'overall'; categoryId: null }
  | { type: 'category'; categoryId: string };

export type BudgetEditorRef = {
  open: (target: BudgetTarget, existing: Budget | null) => void;
  close: () => void;
};

export const BudgetEditor = forwardRef<BudgetEditorRef>(
  function BudgetEditor(_props, ref) {
    const { palette } = useTheme();
    const styles = makeStyles(palette);
    const sheetRef = useRef<BottomSheetModal>(null);
    const { height: windowHeight } = useWindowDimensions();
    // Edge-to-edge: keep the last button above the system bar, and a
    // full-height sheet below the status bar.
    const insets = useSafeAreaInsets();
    const addBudget = useStore((s) => s.addBudget);
    const updateBudget = useStore((s) => s.updateBudget);
    const deleteBudget = useStore((s) => s.deleteBudget);
    const categories = useStore((s) => s.categories);

    const [target, setTarget] = useState<BudgetTarget>({
      type: 'overall',
      categoryId: null,
    });
    const [existing, setExisting] = useState<Budget | null>(null);
    const [amountText, setAmountText] = useState('');

    useImperativeHandle(
      ref,
      () => ({
        open: (t, e) => {
          setTarget(t);
          setExisting(e);
          setAmountText(e?.amount ? String(e.amount) : '');
          sheetRef.current?.present();
        },
        close: () => sheetRef.current?.dismiss(),
      }),
      [],
    );

    const [busy, run] = useBusy();

    const amount = parseFloat(amountText.replace(/[^0-9.]/g, ''));
    const amountProblem =
      !amountText.trim() || isNaN(amount) || amount <= 0
        ? 'Enter an amount above 0.'
        : null;

    const handleSave = async () => {
      if (amountProblem) return;

      if (existing) {
        await updateBudget(existing.id, { amount });
      } else {
        await addBudget({
          type: target.type,
          categoryId: target.categoryId,
          amount,
          periodType: 'monthly',
          // stored but no longer editable; nothing reads it yet
          warnThreshold: 0.8,
        });
      }
      Haptics.notificationAsync(
        Haptics.NotificationFeedbackType.Success,
      ).catch(() => {});
      sheetRef.current?.dismiss();
    };

    const handleDelete = async () => {
      if (existing) await deleteBudget(existing.id);
      sheetRef.current?.dismiss();
    };

    const confirmDelete = () => {
      Alert.alert(
        'Remove this budget?',
        'Your transactions are not affected.',
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Remove',
            style: 'destructive',
            onPress: () => void run(handleDelete),
          },
        ],
      );
    };

    const renderBackdrop = useCallback(
      (props: BottomSheetBackdropProps) => (
        <BottomSheetBackdrop
          {...props}
          appearsOnIndex={0}
          disappearsOnIndex={-1}
          opacity={0.45}
        />
      ),
      [],
    );

    const maxSheetHeight = useMemo(
      () => windowHeight * SHEET_MAX_HEIGHT_RATIO,
      [windowHeight],
    );

    // The header is one line; a long category name goes below it and wraps.
    const categoryName =
      target.type === 'category'
        ? (categories.find((c) => c.id === target.categoryId)?.name ??
          'Category')
        : null;

    return (
      <BottomSheetModal
        ref={sheetRef}
        enableDynamicSizing
        maxDynamicContentSize={maxSheetHeight}
        backdropComponent={renderBackdrop}
        backgroundStyle={{ backgroundColor: palette.surface }}
        handleIndicatorStyle={{ backgroundColor: palette.borderStrong }}
        keyboardBehavior="interactive"
        topInset={insets.top}
      >
        {/* Scrolls when content is taller than the sheet's max height. */}
        <BottomSheetScrollView
          contentContainerStyle={[
            styles.container,
            { paddingBottom: 18 + insets.bottom },
          ]}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.heading}>
            <SheetHeader
              title={target.type === 'overall' ? 'Monthly budget' : 'Budget'}
            />
            {categoryName ? (
              <Text style={styles.categoryName}>{categoryName}</Text>
            ) : null}
          </View>

          <TextField
            label="Amount"
            amount
            keyboardType="decimal-pad"
            value={amountText}
            onChangeText={(s) => setAmountText(sanitizeAmountText(s))}
            placeholder="₹0"
            autoFocus
          />

          {amountProblem ? (
            <Text style={styles.hint}>{amountProblem}</Text>
          ) : null}

          <View style={styles.footer}>
            {existing ? (
              <Button
                label="Remove budget"
                variant="danger"
                onPress={confirmDelete}
                loading={busy}
                fullWidth
              />
            ) : null}
            <Button
              label="Save budget"
              variant="primary"
              icon="check"
              onPress={() => void run(handleSave)}
              loading={busy}
              fullWidth
              disabled={!!amountProblem}
            />
          </View>
        </BottomSheetScrollView>
      </BottomSheetModal>
    );
  },
);

function makeStyles(palette: Palette) {
  return StyleSheet.create({
    container: {
      paddingHorizontal: 18,
      paddingTop: 6,
      gap: 18,
    },
    heading: {
      gap: THEME.space.xs,
    },
    categoryName: {
      fontFamily: THEME.font.medium,
      fontSize: THEME.fontSize.lg,
      color: palette.ink,
      paddingHorizontal: THEME.space.xs,
    },
    hint: {
      fontFamily: 'Inter_400Regular',
      fontSize: 12,
      color: palette.inkMuted,
      paddingHorizontal: 4,
    },
    footer: {
      gap: 8,
    },
  });
}
