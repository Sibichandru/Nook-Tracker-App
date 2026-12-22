/**
 * Domain types for Nook. The local DB schema, repositories, store, and screens
 * all consume these. Adding a field here is the first step of any data change.
 */

export type Source = 'manual' | 'sms' | 'recurring' | 'notification';

/**
 * Lifecycle status for an expense row.
 *
 *   - `confirmed`: visible everywhere; counts toward aggregates.
 *   - `pending`:   detected from a notification, awaiting user review.
 *                  Surfaces in the dashboard's pending tray only; excluded
 *                  from totals/charts until confirmed.
 *   - `rejected`:  user dismissed the detection; soft-deleted. Hidden by
 *                  default but recoverable from the search screen.
 */
export type ExpenseStatus = 'confirmed' | 'pending' | 'rejected';

export type Period = 'day' | 'week' | 'month' | 'year' | 'custom';

export type PaymentMethod = 'cash' | 'card' | 'upi' | 'bank';

export type TxnType = 'expense' | 'income';

export type ChartKind = 'bar' | 'donut' | 'line' | 'budget';

export type Density = 'compact' | 'dense';

export type Frequency = 'daily' | 'weekly' | 'monthly';

export type ThemeScheme = 'light' | 'dark' | 'system';

export interface Expense {
  id: string;
  amount: number;
  type: TxnType;
  categoryId: string;
  merchant: string | null;
  paymentMethod: PaymentMethod;
  note: string | null;
  tags: string[];
  /** ISO date — `YYYY-MM-DD` */
  date: string;
  /** Local time — `HH:MM` */
  time: string;
  source: Source;
  status: ExpenseStatus;
  recurringId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Category {
  id: string;
  name: string;
  /** PIcon name */
  icon: string;
  /** Hex color */
  color: string;
  /** True for user-created categories; false for seeded defaults */
  custom: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Budget {
  id: string;
  type: 'overall' | 'category';
  categoryId: string | null;
  amount: number;
  periodType: 'monthly';
  /** 0..1 — surface warning when usage crosses this fraction */
  warnThreshold: number;
  createdAt: string;
  updatedAt: string;
}

export interface RecurringExpense {
  id: string;
  amount: number;
  type: TxnType;
  categoryId: string;
  merchant: string;
  paymentMethod: PaymentMethod;
  note: string | null;
  frequency: Frequency;
  /** Every N weeks/months (weekly/monthly only; daily is always 1). */
  intervalCount: number;
  /** Day of month 1-31 (monthly only); `null` falls back to `startDate`'s day. */
  byMonthDay: number | null;
  /** Weekdays 0=Sun..6=Sat (weekly only); `[]` falls back to `startDate`'s weekday. */
  byWeekDays: number[];
  /** ISO date — `YYYY-MM-DD` */
  startDate: string;
  /** ISO date — `YYYY-MM-DD` */
  nextOccurrence: string;
  /** ISO date of the most recently materialized occurrence, or null */
  lastGenerated: string | null;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Settings {
  currency: string;
  /** Date format token, e.g. `'DD MMM YYYY'` */
  dateFormat: string;
  themeScheme: ThemeScheme;
  /** AccentKey from constants/theme.ts ACCENTS */
  accent: string;
  density: Density;
  defaultChart: ChartKind;
  onboarded: boolean;
  /** ISO timestamp when default categories were seeded, or null */
  seededAt: string | null;
  /**
   * Whether the user has opted in to automatic expense capture from bank
   * notifications. Off by default — privacy-respecting opt-in.
   *
   * Turned on only after the consent prompt (`lib/notifications/consent.ts`).
   * When false, `allowlist.json` is written as `[]`, so the native listener
   * (still bound once Notification Access is granted) reads and writes
   * nothing; turning it off also empties the queue and rejects files. The
   * drain hook is a no-op and the dashboard setup banner stays hidden.
   */
  notificationCaptureEnabled: boolean;
  /**
   * Whether SMS notifications (`SMS_PACKAGES` in `lib/notifications/allowlist.ts`)
   * are captured too. A separate consent, off by default, only meaningful
   * while `notificationCaptureEnabled` is on.
   */
  smsCaptureEnabled: boolean;
  /**
   * Extra app packages the user has opted into capturing from, on top of the
   * built-in list in `lib/notifications/allowlist.ts`. Additive only — built-ins
   * can't be removed from here.
   *
   * Populated from the notification diagnostics screen, which discovers
   * candidates from the native listener's debug log. Written to
   * `allowlist.json` by `syncAllowlist`, which the native service re-reads on
   * its next notification — so adding an app never needs a rebuild.
   */
  notificationPackages: string[];
  /**
   * Whether to post a reminder when auto-captured expenses are left unreviewed.
   * Off by default — it needs POST_NOTIFICATIONS, which we only ask for once
   * the user has asked for the feature.
   *
   * Scheduled on backgrounding and cancelled on foregrounding, so it never
   * fires while the user is in the app. See lib/notifications/reminder.ts.
   */
  pendingReminderEnabled: boolean;
}

export interface Filters {
  period: Period;
  /** Only meaningful when period === 'custom' */
  startDate?: string;
  endDate?: string;
  categoryIds: string[];
  paymentMethods: PaymentMethod[];
  minAmount?: number;
  maxAmount?: number;
  tags: string[];
}
