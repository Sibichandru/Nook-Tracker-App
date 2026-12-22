import type { Migration } from './index';

/**
 * Schema v3: richer recurring-expense schedules.
 *
 * Adds:
 *   - `recurring_expenses.interval_count` — "every N weeks/months" (weekly
 *     and monthly only; daily always steps by 1). Defaults to 1 so existing
 *     rules keep firing exactly as before.
 *   - `recurring_expenses.by_month_day` (nullable) — day of month 1-31 for
 *     monthly rules. `NULL` means "use the day from `start_date`", which is
 *     today's behavior — no backfill needed.
 *   - `recurring_expenses.by_week_days` (nullable) — comma-separated weekday
 *     numbers (0=Sun..6=Sat) for weekly rules, e.g. `"1,4"` for Mon & Thu.
 *     `NULL`/empty means "use the weekday from `start_date`", today's
 *     behavior — no backfill needed.
 */
export const v3: Migration = {
  version: 3,
  up: async (db) => {
    await db.execAsync(`
      ALTER TABLE recurring_expenses ADD COLUMN interval_count INTEGER NOT NULL DEFAULT 1;
      ALTER TABLE recurring_expenses ADD COLUMN by_month_day INTEGER;
      ALTER TABLE recurring_expenses ADD COLUMN by_week_days TEXT;
    `);
  },
};
