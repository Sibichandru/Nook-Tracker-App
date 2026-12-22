import {
  BottomSheetBackdrop,
  type BottomSheetBackdropProps,
  BottomSheetModal,
  BottomSheetScrollView,
  type BottomSheetScrollViewMethods,
} from '@gorhom/bottom-sheet';
import * as Haptics from 'expo-haptics';
import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useReducer,
  useRef,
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
import { StepDots } from '@/components/ui/StepDots';
import { THEME } from '@/constants/theme';
import {
  validateForSave,
  validateStep,
} from '@/lib/domain/transactionDraft';
import { useStore } from '@/lib/store';
import { type Palette, useTheme } from '@/lib/theme';
import type { Expense } from '@/lib/types';
import { useBusy } from '@/lib/useBusy';

import { StepAmount } from './StepAmount';
import { StepCategory } from './StepCategory';
import { StepDetails } from './StepDetails';
import { initialSheetState, sheetReducer, type SheetStep } from './sheetState';

export type AddTxnSheetRef = {
  openCreate: () => void;
  openEdit: (expense: Expense) => void;
  /** Open a to-review transaction for one-shot confirm/reject. */
  openReview: (expense: Expense) => void;
  close: () => void;
};

const STEP_TITLES = ['Amount', 'Category', 'Details'];
const MODE_TITLES = {
  create: 'New transaction',
  edit: 'Edit transaction',
  review: 'Review',
};

function primaryLabel(mode: 'create' | 'edit' | 'review', step: number): string {
  if (step < 2) return 'Continue';
  if (mode === 'review') return 'Confirm';
  return 'Save transaction';
}

export const AddTxnSheet = forwardRef<AddTxnSheetRef>(
  function AddTxnSheet(_props, ref) {
    const { palette } = useTheme();
    // Edge-to-edge: keep the button above the system bar and the sheet below
    // the status bar.
    const insets = useSafeAreaInsets();
    const styles = makeStyles(palette, insets.bottom);
    const sheetRef = useRef<BottomSheetModal>(null);
    const scrollRef = useRef<BottomSheetScrollViewMethods>(null);
    const { height: windowHeight } = useWindowDimensions();
    const [state, dispatch] = useReducer(sheetReducer, initialSheetState);
    const addExpense = useStore((s) => s.addExpense);
    const updateExpense = useStore((s) => s.updateExpense);
    const deleteExpense = useStore((s) => s.deleteExpense);
    const rejectExpense = useStore((s) => s.rejectExpense);
    const [busy, run] = useBusy();

    useImperativeHandle(
      ref,
      () => ({
        openCreate: () => {
          dispatch({ type: 'open-create' });
          sheetRef.current?.present();
        },
        openEdit: (expense) => {
          dispatch({ type: 'open-edit', expense });
          sheetRef.current?.present();
        },
        openReview: (expense) => {
          dispatch({ type: 'open-review', expense });
          sheetRef.current?.present();
        },
        close: () => sheetRef.current?.dismiss(),
      }),
      [],
    );

    const handleClose = useCallback(() => sheetRef.current?.dismiss(), []);

    // Each step starts at its top: Continue may be tapped from a scrolled view.
    useEffect(() => {
      scrollRef.current?.scrollTo({ y: 0, animated: false });
    }, [state.step]);

    const handleSave = async () => {
      const errors = validateForSave(state.draft);
      if (Object.keys(errors).length > 0) {
        // Send user back to the step that has the first error; go-to first so
        // it can't clear the errors we set next.
        const target: SheetStep = errors.amount ? 0 : errors.categoryId ? 1 : 2;
        dispatch({ type: 'go-to', step: target });
        dispatch({ type: 'set-errors', errors });
        return;
      }
      // categoryId is guaranteed non-null after validateForSave passed
      if (!state.draft.categoryId) return;

      const payload = {
        amount: state.draft.amount,
        type: state.draft.type,
        categoryId: state.draft.categoryId,
        merchant: state.draft.merchant,
        paymentMethod: state.draft.paymentMethod,
        note: state.draft.note,
        tags: state.draft.tags,
        date: state.draft.date,
        time: state.draft.time,
        status: 'confirmed' as const,
      };

      // Edit and review both flow through updateExpense — review just
      // happens to flip status: 'pending' → 'confirmed' via the payload.
      const write =
        (state.mode === 'edit' || state.mode === 'review') && state.initial
          ? updateExpense(state.initial.id, payload)
          : addExpense({
              ...payload,
              source: 'manual',
              recurringId: null,
            });
      return write
        .then(() => {
          Haptics.notificationAsync(
            Haptics.NotificationFeedbackType.Success,
          ).catch(() => {});
          handleClose();
        })
        .catch(() => {
          Haptics.notificationAsync(
            Haptics.NotificationFeedbackType.Error,
          ).catch(() => {});
          Alert.alert('Could not save', 'Please try again.');
        });
    };

    const handleDelete = () => {
      if (state.mode !== 'edit' || !state.initial) return;
      Alert.alert(
        'Delete this transaction?',
        'This cannot be undone.',
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Delete',
            style: 'destructive',
            onPress: () => {
              const id = state.initial?.id;
              if (!id) return;
              // run() shows a short alert if this fails; the sheet stays open.
              void run(() => deleteExpense(id).then(handleClose));
            },
          },
        ],
      );
    };

    const handleReject = () => {
      if (state.mode !== 'review' || !state.initial) return;
      Alert.alert(
        'Remove this?',
        'It will be removed from your to-review list, and its text and merchant name deleted.',
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Remove',
            style: 'destructive',
            onPress: () => {
              const id = state.initial?.id;
              if (!id) return;
              // run() shows a short alert if this fails; the sheet stays open.
              void run(() => rejectExpense(id).then(handleClose));
            },
          },
        ],
      );
    };

    const handlePrimary = () => {
      if (state.step < 2) {
        const errors = validateStep(state.draft, state.step);
        if (state.mode === 'create' && Object.keys(errors).length > 0) {
          dispatch({ type: 'set-errors', errors });
          return;
        }
        dispatch({ type: 'next' });
        return;
      }
      void run(handleSave);
    };

    const handleBack = () => {
      if (state.step > 0) {
        dispatch({ type: 'prev' });
      } else {
        handleClose();
      }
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

    // Sheet hugs its content via gorhom's dynamic sizing. Content height
    // changes per step (small for Amount, larger for Details). maxDynamicContentSize
    // caps very tall content (e.g. Details with keyboard open) so the sheet
    // doesn't push past the screen — BottomSheetScrollView handles overflow.
    const maxSheetHeight = useMemo(
      () => windowHeight * SHEET_MAX_HEIGHT_RATIO,
      [windowHeight],
    );

    // A captured item can't be confirmed while it is still uncategorized.
    const confirmBlocked =
      state.step === 2 &&
      state.mode === 'review' &&
      state.draft.categoryId === 'uncategorized';

    return (
      <BottomSheetModal
        ref={sheetRef}
        enableDynamicSizing
        maxDynamicContentSize={maxSheetHeight}
        topInset={insets.top}
        backdropComponent={renderBackdrop}
        backgroundStyle={{ backgroundColor: palette.surface }}
        handleIndicatorStyle={{ backgroundColor: palette.borderStrong }}
        keyboardBehavior="interactive"
        keyboardBlurBehavior="restore"
      >
        {/* Scrolls when a step is taller than the sheet's max height (short
            phones, keyboard open). "handled" lets a button tap through while
            the keyboard is up instead of only closing the keyboard. */}
        <BottomSheetScrollView
          ref={scrollRef}
          contentContainerStyle={styles.container}
          keyboardShouldPersistTaps="handled"
        >
          {/* The step name sits with the counter: next to the 22px title it
              would be cut off on most phones. */}
          <SheetHeader
            title={MODE_TITLES[state.mode]}
            onClose={handleBack}
            closeIcon={state.step > 0 ? 'back' : 'close'}
            right={
              <Text
                style={styles.counter}
                numberOfLines={1}
                maxFontSizeMultiplier={1.3}
                accessibilityLiveRegion="polite"
                accessibilityLabel={`${STEP_TITLES[state.step]}, step ${state.step + 1} of 3`}
              >
                {STEP_TITLES[state.step]} · {state.step + 1}/3
              </Text>
            }
          />

          <View style={styles.dotsWrap}>
            <StepDots total={3} current={state.step} />
          </View>

          <View style={styles.body}>
            {state.step === 0 ? (
              <StepAmount
                amount={state.draft.amount}
                type={state.draft.type}
                error={state.errors.amount}
                onAmountChange={(n) =>
                  dispatch({ type: 'patch', patch: { amount: n } })
                }
                onTypeChange={(t) =>
                  dispatch({ type: 'patch', patch: { type: t } })
                }
              />
            ) : state.step === 1 ? (
              <StepCategory
                categoryId={state.draft.categoryId}
                openedCategoryId={state.initial?.categoryId ?? null}
                error={state.errors.categoryId}
                onCategoryChange={(id) =>
                  dispatch({ type: 'patch', patch: { categoryId: id } })
                }
              />
            ) : (
              <StepDetails
                draft={state.draft}
                onPatch={(patch) => dispatch({ type: 'patch', patch })}
                onDelete={
                  state.mode === 'edit'
                    ? handleDelete
                    : state.mode === 'review'
                      ? handleReject
                      : undefined
                }
                deleteLabel={
                  state.mode === 'review'
                    ? 'Remove'
                    : 'Delete transaction'
                }
              />
            )}
          </View>

          <View style={styles.footer}>
            {confirmBlocked ? (
              <Text style={styles.hint}>Choose a category to confirm</Text>
            ) : null}
            <Button
              label={primaryLabel(state.mode, state.step)}
              variant="primary"
              icon={state.step < 2 ? 'chevron' : 'check'}
              onPress={handlePrimary}
              disabled={confirmBlocked}
              loading={busy}
              fullWidth
            />
          </View>
        </BottomSheetScrollView>
      </BottomSheetModal>
    );
  },
);

function makeStyles(palette: Palette, bottomInset: number) {
  return StyleSheet.create({
    container: {
      // contentContainerStyle: no flex/flexGrow — dynamic sizing reads the
      // content's own height; growing to fill would break the content-hugs-
      // sheet behaviour.
      paddingHorizontal: 18,
      paddingTop: 6,
      paddingBottom: 18 + bottomInset,
      gap: 12,
    },
    counter: {
      fontFamily: THEME.font.body,
      fontSize: THEME.fontSize.sm,
      color: palette.inkMuted,
      minWidth: 36,
      textAlign: 'right',
    },
    dotsWrap: {
      alignItems: 'center',
      paddingVertical: 4,
    },
    body: {
      paddingTop: 8,
      paddingBottom: 8,
    },
    footer: {
      paddingTop: 4,
      gap: 8,
    },
    // Same as the recurring sheet's disabled-save hint.
    hint: {
      fontFamily: THEME.font.body,
      fontSize: THEME.fontSize.sm,
      color: palette.inkMuted,
      textAlign: 'center',
    },
  });
}
