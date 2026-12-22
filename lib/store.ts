/**
 * Nook's app-wide state store (Zustand).
 *
 * Architecture:
 *   - One flat store. No slices — kept intentionally simple.
 *   - Actions call repositories first, then update local state on success.
 *     `updateSettings` is the exception: state first, then the write.
 *   - `hydrate()` runs once per process (started in app/_layout.tsx); after
 *     that, every read is from this store, every write goes here first.
 *   - UI state (active chart / period / category filter) lives alongside
 *     persisted state for ergonomic single-hook access. The persisted
 *     `settings.defaultChart` seeds `ui.activeChart` at hydration time.
 */

import { create } from 'zustand';

import {
  BudgetsRepo,
  CategoriesRepo,
  ExpensesRepo,
  RecurringRepo,
  SettingsRepo,
} from './db/repositories';
import { getDatabase } from './db/database';
import { dedupeImport, type ImportedExpense } from './domain/csv';
import { toISODate } from './domain/dates';
import { withNewRows } from './domain/expenseOrder';
import { computeOccurrences } from './domain/recurring';
import { DEFAULT_SETTINGS } from './domain/settings';
import type {
  Budget,
  Category,
  ChartKind,
  Expense,
  Filters,
  Period,
  RecurringExpense,
  Settings,
} from './types';

type UIState = {
  activeChart: ChartKind;
  activePeriod: Period;
  activeCategoryFilter: string | null;
  /** Local `YYYY-MM-DD`: set at hydrate, moved on by `refreshToday`. */
  today: string;
};

type StoreState = {
  hydrated: boolean;
  expenses: Expense[];
  categories: Category[];
  budgets: Budget[];
  recurring: RecurringExpense[];
  settings: Settings;
  filters: Filters;
  ui: UIState;
};

type StoreActions = {
  hydrate: () => Promise<void>;

  addExpense: (
    input: Omit<Expense, 'id' | 'createdAt' | 'updatedAt'>,
  ) => Promise<Expense>;
  updateExpense: (
    id: string,
    patch: Partial<Omit<Expense, 'id' | 'createdAt'>>,
  ) => Promise<void>;
  deleteExpense: (id: string) => Promise<void>;
  /**
   * Inserts rows in one transaction, then updates state once. All or none:
   * if the insert fails nothing is stored, state is unchanged and the error
   * propagates. Rows go ahead of existing ones with the same date and time.
   */
  insertExpenses: (rows: ImportedExpense[]) => Promise<Expense[]>;
  /**
   * Inserts CSV rows in one transaction, skipping rows that already exist
   * (same date, time, amount, type and merchant). Hidden rejected rows don't
   * count (`dedupeImport`); the drain still reads the full list.
   */
  importExpenses: (
    rows: ImportedExpense[],
  ) => Promise<{ added: number; skipped: number }>;
  /**
   * Flip a pending detection to confirmed. Optional patch lets the review
   * sheet apply field edits in the same write (e.g. picking a real category
   * to replace 'uncategorized').
   */
  confirmExpense: (
    id: string,
    patch?: Partial<Omit<Expense, 'id' | 'createdAt'>>,
  ) => Promise<void>;
  /**
   * Soft-delete a pending detection. Its note and merchant are cleared; the
   * row stays hidden (lists and search show confirmed rows only) with its
   * amount, date and time so the drain's dedupe skips the same payment next
   * time.
   */
  rejectExpense: (id: string) => Promise<void>;

  addCategory: (
    input: Omit<Category, 'id' | 'createdAt' | 'updatedAt'>,
  ) => Promise<Category>;
  updateCategory: (
    id: string,
    patch: Partial<Omit<Category, 'id' | 'createdAt'>>,
  ) => Promise<void>;
  deleteCategory: (id: string) => Promise<void>;

  addBudget: (
    input: Omit<Budget, 'id' | 'createdAt' | 'updatedAt'>,
  ) => Promise<Budget>;
  updateBudget: (
    id: string,
    patch: Partial<Omit<Budget, 'id' | 'createdAt'>>,
  ) => Promise<void>;
  deleteBudget: (id: string) => Promise<void>;

  addRecurring: (
    input: Omit<RecurringExpense, 'id' | 'createdAt' | 'updatedAt'>,
  ) => Promise<RecurringExpense>;
  updateRecurring: (
    id: string,
    patch: Partial<Omit<RecurringExpense, 'id' | 'createdAt'>>,
  ) => Promise<void>;
  deleteRecurring: (id: string) => Promise<void>;

  updateSettings: (patch: Partial<Settings>) => Promise<void>;

  setFilters: (patch: Partial<Filters>) => void;
  setActiveChart: (chart: ChartKind) => void;
  setActivePeriod: (period: Period) => void;
  setActiveCategoryFilter: (categoryId: string | null) => void;
  /** Moves `ui.today` on when the local day has changed since it was set. */
  refreshToday: () => void;

  /**
   * Materializes any missed occurrences for active recurring rules.
   * Idempotent — safe to call multiple times in a session.
   */
  runRecurringEngine: () => Promise<void>;
};

const DEFAULT_FILTERS: Filters = {
  period: 'month',
  categoryIds: [],
  paymentMethods: [],
  tags: [],
};

const DEFAULT_UI: UIState = {
  activeChart: 'bar',
  activePeriod: 'month',
  activeCategoryFilter: null,
  today: toISODate(new Date()),
};

const sortCategories = (cats: Category[]): Category[] =>
  [...cats].sort((a, b) => {
    if (a.custom !== b.custom) return a.custom ? 1 : -1;
    return a.name.localeCompare(b.name);
  });

type CatchUp = { newExpenses: Expense[]; updatedRules: RecurringExpense[] };

/**
 * Side-effect helper: for each active rule, insert any missed expense rows and
 * advance the rule's lastGenerated cursor in one transaction, so a crash can't
 * leave rows inserted with the cursor behind (duplicates on the next run).
 * Each rule's results go into the caller's `out` only once its transaction
 * commits, so if a later rule throws, `out` still holds everything that did.
 */
async function materializeRecurring(
  rules: RecurringExpense[],
  out: CatchUp,
): Promise<void> {
  const now = new Date();
  const db = await getDatabase();

  for (const rule of rules) {
    if (!rule.active) continue;
    const dates = computeOccurrences(rule, now);
    if (dates.length === 0) continue;

    const last = dates[dates.length - 1];
    const created: Expense[] = [];
    await db.withTransactionAsync(async () => {
      for (const date of dates) {
        created.push(
          await ExpensesRepo.create({
            amount: rule.amount,
            type: rule.type,
            categoryId: rule.categoryId,
            merchant: rule.merchant,
            paymentMethod: rule.paymentMethod,
            note: rule.note,
            tags: [],
            date,
            time: '00:00',
            source: 'recurring',
            status: 'confirmed',
            recurringId: rule.id,
          }),
        );
      }
      await RecurringRepo.markGenerated(rule.id, last);
    });

    out.newExpenses.push(...created);
    out.updatedRules.push({
      ...rule,
      lastGenerated: last,
      updatedAt: new Date().toISOString(),
    });
  }
}

/**
 * Applies advanced cursors only, so a field the user changed while a run was
 * in flight (e.g. toggling the rule off) isn't overwritten by the run's
 * snapshot.
 */
const withCursors = (
  rules: RecurringExpense[],
  updated: RecurringExpense[],
): RecurringExpense[] =>
  rules.map((r) => {
    const u = updated.find((x) => x.id === r.id);
    return u
      ? { ...r, lastGenerated: u.lastGenerated, updatedAt: u.updatedAt }
      : r;
  });

/** The hydrate run, in flight or done; cleared when it fails. See `hydrate`. */
let hydrating: Promise<void> | null = null;

/**
 * Tail of the queued transactions: engine runs, batch inserts (drain, CSV
 * import) and category deletes. They share one connection, and expo-sqlite's
 * withTransactionAsync answers a BEGIN inside another transaction with a
 * ROLLBACK that ends that other transaction, so two must never overlap. The
 * drain and the foreground engine run both start on 'active'.
 */
let txnTail: Promise<unknown> = Promise.resolve();

/** Runs `task` once every earlier queued task has settled, failed or not. */
function queueTxn<T>(task: () => Promise<T>): Promise<T> {
  const run = txnTail.catch(() => {}).then(task);
  txnTail = run;
  return run;
}

/** Tail of the serialised settings writes; see `updateSettings`. */
let settingsWrite: Promise<void> = Promise.resolve();

export const useStore = create<StoreState & StoreActions>((set, get) => ({
  hydrated: false,
  expenses: [],
  categories: [],
  budgets: [],
  recurring: [],
  settings: DEFAULT_SETTINGS,
  filters: DEFAULT_FILTERS,
  ui: DEFAULT_UI,

  hydrate: () => {
    // One run per process: the root layout starts it at import time and
    // HydrationGate awaits the same promise. A second run would repeat the
    // recurring catch-up from the cursors it listed and insert duplicate rows.
    // A failed run is forgotten, so "Try again" starts a fresh one.
    hydrating ??= (async () => {
      const [categories, initialExpenses, budgets, recurring, settings] =
        await Promise.all([
          CategoriesRepo.list(),
          ExpensesRepo.list(),
          BudgetsRepo.list(),
          // All rules, paused ones too, so the recurring screen can show and
          // resume them; materializeRecurring skips inactive rules.
          RecurringRepo.list(),
          SettingsRepo.get(),
        ]);

      // Catch up on missed occurrences from active recurring rules before
      // exposing data to the UI. New expense rows get inserted and rule
      // cursors advanced, then we merge the results into what we listed.
      const caughtUp: CatchUp = { newExpenses: [], updatedRules: [] };
      try {
        await materializeRecurring(recurring, caughtUp);
      } catch (e) {
        // Deliberately non-fatal: one bad rule must not lock the user out of
        // all their data. Rules that committed are merged below; the failing
        // rule's transaction rolled back, so its cursor is unchanged and the
        // next engine run or launch retries it.
        console.error(
          'Recurring catch-up failed:',
          e instanceof Error ? e.name : typeof e,
        );
      }
      const expenses = withNewRows(caughtUp.newExpenses, initialExpenses);
      const mergedRecurring = withCursors(recurring, caughtUp.updatedRules);

      set({
        categories,
        expenses,
        budgets,
        recurring: mergedRecurring,
        settings,
        ui: {
          ...DEFAULT_UI,
          activeChart: settings.defaultChart,
          today: toISODate(new Date()),
        },
        hydrated: true,
      });
    })().catch((e: unknown) => {
      hydrating = null;
      throw e;
    });
    return hydrating;
  },

  runRecurringEngine: () =>
    // Runs are queued, so each reads the cursors the previous one set: two
    // callers (repeated resume toggles, the add sheet, the foreground run)
    // can't compute from the same stale cursor, and no other queued
    // transaction overlaps. A failed run still rejects for its own caller but
    // doesn't block the next one.
    // ponytail: single-statement writes (add/edit/delete) don't queue; one can
    // still land inside an engine transaction. Queue every write if that ever
    // shows up.
    queueTxn(async () => {
      const caughtUp: CatchUp = { newExpenses: [], updatedRules: [] };
      try {
        await materializeRecurring(
          get().recurring.filter((r) => r.active),
          caughtUp,
        );
      } finally {
        // Apply what committed even when a later rule threw; the error
        // still propagates to the caller.
        if (caughtUp.updatedRules.length > 0) {
          set((s) => ({
            expenses: withNewRows(caughtUp.newExpenses, s.expenses),
            recurring: withCursors(s.recurring, caughtUp.updatedRules),
          }));
        }
      }
    }),

  addExpense: async (input) => {
    const expense = await ExpensesRepo.create(input);
    set((s) => ({ expenses: withNewRows([expense], s.expenses) }));
    return expense;
  },
  updateExpense: async (id, patch) => {
    await ExpensesRepo.update(id, patch);
    const now = new Date().toISOString();
    set((s) => ({
      expenses: s.expenses.map((e) =>
        e.id === id ? { ...e, ...patch, updatedAt: now } : e,
      ),
    }));
  },
  deleteExpense: async (id) => {
    await ExpensesRepo.delete(id);
    set((s) => ({ expenses: s.expenses.filter((e) => e.id !== id) }));
  },
  insertExpenses: async (rows) => {
    if (rows.length === 0) return [];
    const created = await queueTxn(() => ExpensesRepo.createMany(rows));
    set((s) => ({ expenses: withNewRows(created, s.expenses) }));
    return created;
  },
  importExpenses: async (rows) => {
    const { fresh, skipped } = dedupeImport(rows, get().expenses);
    const created = await get().insertExpenses(fresh);
    return { added: created.length, skipped };
  },
  confirmExpense: async (id, patch) => {
    const merged: Partial<Omit<Expense, 'id' | 'createdAt'>> = {
      ...patch,
      status: 'confirmed',
    };
    await ExpensesRepo.update(id, merged);
    const now = new Date().toISOString();
    set((s) => ({
      expenses: s.expenses.map((e) =>
        e.id === id ? { ...e, ...merged, updatedAt: now } : e,
      ),
    }));
  },
  rejectExpense: async (id) => {
    // A rejected detection keeps nothing of the message: no note, no merchant.
    // The drain's duplicate check needs only source, date, time and amount.
    const wipe = get().expenses.find((e) => e.id === id)?.source === 'notification';
    const patch: Partial<Expense> = wipe
      ? { status: 'rejected', note: null, merchant: null }
      : { status: 'rejected' };
    await ExpensesRepo.update(id, patch);
    const now = new Date().toISOString();
    set((s) => ({
      expenses: s.expenses.map((e) =>
        e.id === id ? { ...e, ...patch, updatedAt: now } : e,
      ),
    }));
  },

  addCategory: async (input) => {
    const cat = await CategoriesRepo.create(input);
    set((s) => ({ categories: sortCategories([...s.categories, cat]) }));
    return cat;
  },
  updateCategory: async (id, patch) => {
    await CategoriesRepo.update(id, patch);
    const now = new Date().toISOString();
    set((s) => ({
      categories: sortCategories(
        s.categories.map((c) =>
          c.id === id ? { ...c, ...patch, updatedAt: now } : c,
        ),
      ),
    }));
  },
  deleteCategory: async (id) => {
    // The repo refuses this one too; bail before state drifts from the DB.
    if (id === 'uncategorized') return;
    await queueTxn(() => CategoriesRepo.delete(id));
    // Mirror the repo's transaction: references move to 'uncategorized',
    // the category's budgets go, and no filter keeps pointing at it.
    set((s) => ({
      categories: s.categories.filter((c) => c.id !== id),
      expenses: s.expenses.map((e) =>
        e.categoryId === id ? { ...e, categoryId: 'uncategorized' } : e,
      ),
      recurring: s.recurring.map((r) =>
        r.categoryId === id ? { ...r, categoryId: 'uncategorized' } : r,
      ),
      budgets: s.budgets.filter((b) => b.categoryId !== id),
      filters: {
        ...s.filters,
        categoryIds: s.filters.categoryIds.filter((c) => c !== id),
      },
      ui:
        s.ui.activeCategoryFilter === id
          ? { ...s.ui, activeCategoryFilter: null }
          : s.ui,
    }));
  },

  addBudget: async (input) => {
    const b = await BudgetsRepo.create(input);
    set((s) => ({ budgets: [...s.budgets, b] }));
    return b;
  },
  updateBudget: async (id, patch) => {
    await BudgetsRepo.update(id, patch);
    const now = new Date().toISOString();
    set((s) => ({
      budgets: s.budgets.map((b) =>
        b.id === id ? { ...b, ...patch, updatedAt: now } : b,
      ),
    }));
  },
  deleteBudget: async (id) => {
    await BudgetsRepo.delete(id);
    set((s) => ({ budgets: s.budgets.filter((b) => b.id !== id) }));
  },

  addRecurring: async (input) => {
    const r = await RecurringRepo.create(input);
    set((s) => ({ recurring: [r, ...s.recurring] }));
    return r;
  },
  updateRecurring: async (id, patch) => {
    await RecurringRepo.update(id, patch);
    const now = new Date().toISOString();
    set((s) => ({
      recurring: s.recurring.map((r) =>
        r.id === id ? { ...r, ...patch, updatedAt: now } : r,
      ),
    }));
  },
  deleteRecurring: async (id) => {
    await RecurringRepo.delete(id);
    set((s) => ({ recurring: s.recurring.filter((r) => r.id !== id) }));
  },

  updateSettings: async (patch) => {
    // State first so controls move at once; callers that await still see the
    // new value afterwards.
    set((s) => ({ settings: { ...s.settings, ...patch } }));
    // Writes run one after another and each writes the settings current when
    // it starts, so the last write holds every change made before it.
    const write = settingsWrite
      .catch(() => {})
      .then(() => SettingsRepo.save(get().settings));
    settingsWrite = write;
    try {
      await write;
    } catch (e) {
      // Re-read rather than restore a snapshot. Skipped when a later change
      // has started: its write carries this change too, and settles the row
      // (or re-reads itself if it fails). A failed read keeps the original
      // error the one reported.
      const stored = await SettingsRepo.get().catch(() => null);
      if (stored && settingsWrite === write) set({ settings: stored });
      throw e;
    }
  },

  setFilters: (patch) =>
    set((s) => ({ filters: { ...s.filters, ...patch } })),
  setActiveChart: (chart) =>
    set((s) => ({ ui: { ...s.ui, activeChart: chart } })),
  setActivePeriod: (period) =>
    set((s) => ({ ui: { ...s.ui, activePeriod: period } })),
  setActiveCategoryFilter: (categoryId) =>
    set((s) => ({ ui: { ...s.ui, activeCategoryFilter: categoryId } })),
  refreshToday: () => {
    const today = toISODate(new Date());
    // Same day: no update, so nothing re-renders.
    if (today !== get().ui.today) set((s) => ({ ui: { ...s.ui, today } }));
  },
}));
