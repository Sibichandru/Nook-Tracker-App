# Play Store Readiness Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the app publishable on Google Play as "Alcove" and fix the bugs that produce wrong totals or lose data.

**Architecture:** No structural change. Pure logic moves into `lib/domain/*` and `lib/notifications/queue.ts` so node smoke scripts can pin it; screens and the store call those helpers. One native change (Kotlin listener) makes the JS-written allowlist file the only source of truth for what is captured.

**Tech Stack:** Expo SDK 54, React Native 0.81, TypeScript strict, expo-sqlite, Zustand, date-fns, Kotlin (Expo module). Tests are node smoke scripts run with `node --experimental-strip-types`.

**Spec:** `docs/superpowers/specs/2026-12-18-play-readiness-design.md`

## Global Constraints

- Branch `orch/play-readiness-20261218`. One local commit per task. Never push, amend or rebase.
- Never open: `google-services.json`, `lib/firebase.ts`, `lib/db/seed.ts`, `lib/notifications/__smoke__/parserSmoke.ts`, `lib/domain/__smoke__/splitSmoke.ts`, anything under `assets/`.
- No new dependencies. No new migration (none is needed; settings are one JSON row).
- At most 20 files per task.
- `npm run check` (`tsc --noEmit && expo lint`) passes before every commit. Existing smoke scripts keep passing; never weaken or delete a check.
- Files a smoke script imports use relative value imports with the `.ts` suffix (as `lib/notifications/parser.ts` does) and only `import type` from `@/…`.
- Theme vocabulary: `palette.ink / bg / positive / negative`. Do not introduce `Colors`, `text`, `background`.
- Multi-statement SQLite writes go in `db.withTransactionAsync` (pattern: `lib/db/database.ts:64`).
- Display name is **Alcove**; app ID is **`com.sibichandru.alcove`**. Code identifiers, `nook.db`, `nook:` storage keys, `slug` and `scheme` do not change.
- Independent review of each task's diff before its commit (project workflow step 9). Append terse lines to `orchestration/journal/2026-12-18-play-readiness.md` as work proceeds.
- No device or emulator here: device checks are listed for the human, never reported as passed.

## Deviations from the spec (my calls)

- Five tasks, not four: spec Task 2 would touch 27 files, over the 20-file budget, so it is split into Tasks 2 and 3.
- SMS gating keeps `ALLOWED_PACKAGES` unchanged and gates in `effectivePackages` and the drain, so the unreadable parser fixtures cannot break.
- The amount-field fix (spec B14, "only if the device check fails") is done unconditionally: it cannot be device-checked here and a wrong amount is the costliest bug in a money app.
- The native debug log stops recording notification titles and logs nothing while capture is off, so the consent text is true.
- Guest routing and the version label (spec B15) move to Task 5, which already edits those files.

## Review Focus

1. A notification is appended to the queue while a drain pass is running → it must survive to the next pass. (Task 2, `remainingQueue` test.)
2. An imported CSV contains two identical rows (two same-price purchases in one minute) → both are imported; only rows already in the app are skipped. (Task 2, `dedupeImport` test.)
3. An amount is pasted with separators or junk (`1,250.50`, `₹99`, `1.2.3`) → the number the user sees is the number saved. (Task 3, `sanitizeAmountText` test.)
4. A recurring rule is resumed after more than a year paused → nothing back-fills; the next due date still fires. (Task 2, `resumeCursor` test.)
5. Month ends and zones behind UTC (31 Jan, 28 Feb, Los Angeles at 23:30) → ranges and new-expense dates are the local calendar day. (Task 1, `datesSmoke` under two time zones.)

---

### Task 1: Local dates (B1)

**Files:**
- Modify: `lib/domain/dates.ts`, `lib/domain/periods.ts:27`, `lib/domain/charts.ts:14,74`, `lib/domain/transactionDraft.ts:34`, `lib/domain/recurring.ts:26-31`, `lib/notifications/parser.ts:82-87`, `lib/export.ts:24`, `components/addTxn/StepDetails.tsx:57`, `components/recurring/AddRecurringSheet.tsx:52`, `components/dashboard/charts/BarChart.tsx:20`, `components/dashboard/FilterSheet.tsx:227,234`, `app/(app)/reports.tsx:25-30`, `package.json`
- Create: `lib/domain/__smoke__/datesSmoke.ts`

**Interfaces:**
- Produces (in `lib/domain/dates.ts`): `toISODate(d: Date): string` — local `YYYY-MM-DD`; `parseISODate(iso: string): Date` — local midnight; `fmtDay(iso: string, today?: Date): string`.

- [ ] **Step 1: Write `datesSmoke.ts`** in the style of `recurringSmoke.ts` (`check(name, run)`, `node:assert` strict, exit non-zero on failure). All `Date`s are built with the local constructor so the file is zone-independent. Assertions:

```ts
const ref = new Date(2026, 11, 18, 14, 0);           // Fri 18 Dec 2026, local
rangeFor('day', ref)   → { start: '2026-12-18', end: '2026-12-18' }
rangeFor('week', ref)  → { start: '2026-12-14', end: '2026-12-20' }
rangeFor('month', ref) → { start: '2026-12-01', end: '2026-12-31' }
rangeFor('year', ref)  → { start: '2026-01-01', end: '2026-12-31' }
rangeFor('month', new Date(2026, 0, 31, 23, 30)).end → '2026-01-31'
rangeFor('month', new Date(2026, 1, 10)).end         → '2026-02-28'
previousRange('month', ref) → { start: '2026-11-01', end: '2026-11-30' }
emptyDraft(new Date(2026, 11, 18, 2, 0))   → date '2026-12-18', time '02:00'
emptyDraft(new Date(2026, 11, 18, 23, 30)) → date '2026-12-18', time '23:30'
toISODate(parseISODate('2026-03-01')) → '2026-03-01'
fmtDay('2026-12-18', ref) → 'Today';  fmtDay('2026-12-17', ref) → 'Yesterday'
dailyTotals([], 3, new Date(2026, 11, 18, 2, 0)).map(d => d.date)
  → ['2026-12-16', '2026-12-17', '2026-12-18']
monthlyTotalsAsDaily([expense dated '2026-12-01', amount 50], 1, ref)
  → [{ date: '2026-12-01', amount: 50 }]
```

- [ ] **Step 2: Add the script and watch it fail.** `package.json`:
`"smoke:dates": "TZ=Asia/Kolkata node --experimental-strip-types lib/domain/__smoke__/datesSmoke.ts && TZ=America/Los_Angeles node --experimental-strip-types lib/domain/__smoke__/datesSmoke.ts"`.
Run `npm run smoke:dates`. Expected: FAIL (`toISODate` not exported; month start `2026-11-30` under Kolkata).

- [ ] **Step 3: Implement the two helpers and `fmtDay` in `dates.ts`.** `fmtDay` compares `iso` to `toISODate(today)` and to yesterday's, and labels other days from `parseISODate(iso)`.

- [ ] **Step 4: Replace every site.** `d.toISOString().slice(0, 10)` / `.split('T')[0]` → `toISODate(d)`; `new Date(isoDateString)` → `parseISODate(isoDateString)`. Delete the private copies in `recurring.ts` and `parser.ts` (`formatLocalDate`) and import from `dates.ts`. `lib/**` files import `./dates.ts` / `../domain/dates.ts`; components import `@/lib/domain/dates`. Leave `app/dev/*` alone (flag-gated sandboxes).

- [ ] **Step 5: Verify.** `grep -rn "toISOString()\.\(slice\|split\)" app components lib | grep -v -E "__smoke__|^app/dev/"` → no output. `npm run smoke:dates && npm run smoke:recurring && npm run smoke:parser && npm run check` → all exit 0.

- [ ] **Step 6: Review, then commit** — `fix: use the local calendar day for all date keys and ranges`.

---

### Task 2: Persistence integrity (B2–B7)

**Files:**
- Create: `lib/notifications/queue.ts`, `lib/notifications/__smoke__/captureSmoke.ts`, `lib/domain/__smoke__/dataSmoke.ts`
- Modify: `lib/notifications/drain.ts`, `lib/store.ts`, `lib/domain/recurring.ts`, `lib/domain/__smoke__/recurringSmoke.ts`, `lib/domain/csv.ts`, `lib/db/database.ts`, `lib/db/repositories/categories.ts`, `app/_layout.tsx`, `app/(app)/recurring.tsx`, `app/(app)/settings.tsx`, `components/settings/CategoryManager.tsx`, `package.json`

**Interfaces:**
- Consumes: `toISODate`, `parseISODate` (Task 1).
- Produces:
  - `queue.ts`: `remainingQueue(read: string, current: string): string`
  - `recurring.ts`: `resumeCursor(rule: RecurringExpense, today: Date): string | null`
  - `csv.ts`: `dedupeImport(rows: ImportedExpense[], existing: Pick<Expense, 'date' | 'time' | 'amount' | 'type' | 'merchant'>[]): { fresh: ImportedExpense[]; skipped: number }`
  - store action: `importExpenses(rows: ImportedExpense[]): Promise<{ added: number; skipped: number }>`

- [ ] **Step 1: Write the failing checks.** Add scripts `smoke:capture` and `smoke:data` (same node invocation as `smoke:recurring`).

```ts
// captureSmoke.ts
remainingQueue('a\nb\n', 'a\nb\n')      → ''
remainingQueue('a\nb\n', 'a\nb\nc\n')   → 'c\n'      // appended mid-drain survives
remainingQueue('a\nb\n', 'x\n')         → 'x\n'      // file replaced: keep as is
remainingQueue('', '')                  → ''

// dataSmoke.ts — row(overrides) builds an ImportedExpense
dedupeImport([r1], [])                       → { fresh: [r1], skipped: 0 }
dedupeImport([r1, r2], [existing equal r1])  → { fresh: [r2], skipped: 1 }
dedupeImport([r1, r1], [])                   → { fresh: [r1, r1], skipped: 0 }  // in-file twins both kept
dedupeImport([r1 merchant null], [existing merchant null, same rest]) → skipped 1

// recurringSmoke.ts — append
daily, start '2026-01-01', lastGenerated '2026-01-05':
  resumeCursor(r, new Date('2026-02-10')) → '2026-02-09'
  computeOccurrences({ ...r, lastGenerated: '2026-02-09' }, new Date('2026-02-10')) → ['2026-02-10']
monthly byMonthDay 25, lastGenerated '2026-01-25':
  resumeCursor(r, new Date('2026-03-18')) → '2026-02-25'
daily, lastGenerated '2025-01-01', resumed 2026-06-01 (gap > 366 days) → '2026-05-31'
start in the future, lastGenerated null → null
```

Run all three. Expected: FAIL (functions not defined).

- [ ] **Step 2: Implement the three pure functions.** `resumeCursor` loops `computeOccurrences({ ...rule, active: true, lastGenerated: cursor }, yesterday)` taking the last date until it returns empty (the per-call guards cap one pass), and returns the cursor. `dedupeImport` keys on `date|time|amount|type|merchant ?? ''` against `existing` only. Run the three scripts → PASS.

- [ ] **Step 3: `drain.ts` — process before removing (B2).** Read → process lines → on success re-read the file and write `remainingQueue(contents, current)`. If processing throws, leave the file untouched and rethrow. Fix the header comment and the comment at `useDrainOnForeground.ts:67-70` only if they no longer match.

- [ ] **Step 4: `store.ts`.**
  - `materializeRecurring`: per rule, inserts and `RecurringRepo.markGenerated` inside one `db.withTransactionAsync`; push to the result arrays only after it resolves (B3).
  - `hydrate`: `RecurringRepo.list()` instead of `listActive()` (B4).
  - One module-level `sortExpenses` comparator replaces the two inline copies and is used by `addExpense`.
  - `importExpenses`: `dedupeImport` against `get().expenses`, insert `fresh` in one transaction, one `set`, return counts (B5).
  - `deleteCategory`: after the repo call, in state: expenses and recurring rules with that id → `'uncategorized'`, drop its budgets, remove it from `filters.categoryIds`, null `ui.activeCategoryFilter` if it matches (B7).

- [ ] **Step 5: `categories.ts` `delete(id)`.** Return without writing when `id === 'uncategorized'`. Otherwise one transaction: `UPDATE expenses SET category_id='uncategorized' WHERE category_id=?`; same for `recurring_expenses`; `DELETE FROM budgets WHERE category_id=?`; `DELETE FROM categories WHERE id=?`. `CategoryManager.tsx:29` copy: `Expenses and recurring rules in this category become Uncategorized. Its budget is removed.`

- [ ] **Step 6: `recurring.tsx` resume.** Turning a rule on patches `{ active: true, lastGenerated: resumeCursor(rule, new Date()) }`, then calls `runRecurringEngine()`. Turning off is unchanged.

- [ ] **Step 7: `settings.tsx` import** calls `importExpenses(result.valid)`; success alert: `` `${added} added, ${skipped} already in Alcove.` ``. Preview copy drops "imported rows get fresh IDs".

- [ ] **Step 8: Open failure (B6).** `database.ts`: a failed open clears `openingPromise` so the next call retries. `app/_layout.tsx` `HydrationGate`: on `hydrate()` rejection render title `Couldn't open your data`, the error message, and a `Button` labelled `Try again` that calls `hydrate()` again.

- [ ] **Step 9: Verify.** `npm run smoke:capture && npm run smoke:data && npm run smoke:recurring && npm run smoke:parser && npm run check` → exit 0.

- [ ] **Step 10: Review, then commit** — `fix: make capture drain, recurring catch-up, import and category delete safe against loss and duplication`.

---

### Task 3: Forms and dashboard numbers (B8–B14)

**Files:**
- Create: `lib/useBusy.ts`
- Modify: `lib/domain/currency.ts`, `lib/domain/charts.ts`, `lib/domain/__smoke__/dataSmoke.ts`, `components/addTxn/AddTxnSheet.tsx`, `components/addTxn/StepAmount.tsx`, `components/recurring/AddRecurringSheet.tsx`, `components/budgets/BudgetEditor.tsx`, `components/settings/AddCategorySheet.tsx`, `components/dashboard/FilterSheet.tsx`, `components/dashboard/HeroCard.tsx`, `components/dashboard/charts/DonutChart.tsx`, `app/(app)/reports.tsx`

**Interfaces:**
- Consumes: `rangeFor` (Task 1 behaviour).
- Produces:
  - `currency.ts`: `sanitizeAmountText(s: string): string`
  - `charts.ts`: `monthSpend(expenses: Expense[], ref?: Date): number`
  - `lib/useBusy.ts`: `useBusy(): [busy: boolean, run: (fn: () => Promise<void>) => Promise<void>]`
  - `DonutChart` prop `total?: number` (centre label; defaults to the bucket sum)

- [ ] **Step 1: Add failing checks to `dataSmoke.ts`.**

```ts
sanitizeAmountText('12.50')    → '12.50'
sanitizeAmountText('12.')      → '12.'
sanitizeAmountText('1,250.50') → '1250.50'
sanitizeAmountText('₹99')      → '99'
sanitizeAmountText('1.2.3')    → '1.23'
sanitizeAmountText('12.345')   → '12.34'
sanitizeAmountText('abc')      → ''
sanitizeAmountText('1234567890123') → '12345678'      // at most 8 integer digits, 2 decimals

const ref = new Date(2026, 11, 18, 14, 0);
monthSpend([exp('2026-12-01', 100), exp('2026-12-31', 50),
            exp('2026-11-30', 999), income('2026-12-05', 700)], ref) → 150
```

Run `npm run smoke:data`. Expected: FAIL.

- [ ] **Step 2: Implement both.** `monthSpend` sums `type === 'expense'` rows whose date is inside `rangeFor('month', ref)` (callers pass confirmed rows). Run → PASS.

- [ ] **Step 3: `StepAmount.tsx` (B14).** The hidden input is driven by local text state: `onChangeText` stores `sanitizeAmountText(s)` and calls `onAmountChange(parseFloat(text) || 0)`. When the `amount` prop changes to a value different from `parseFloat(text) || 0` (quick-add chips, opening an edit), reset the text from the prop.

- [ ] **Step 4: `useBusy`.** `run` ignores calls while one is in flight (ref guard, so a same-frame double tap is caught), sets `busy`, awaits `fn`, shows `Alert.alert('Something went wrong', message)` on rejection, and always clears.

- [ ] **Step 5: Guard the four save paths (B12).** `AddTxnSheet.handleSave`, `AddRecurringSheet.handleSave`, `BudgetEditor.handleSave` + `handleDelete`, `AddCategorySheet.handleSave` run through `run`; each Save `Button` gets `loading={busy}`.

- [ ] **Step 6: `AddTxnSheet.tsx` (B8, B13).** The update payload is the nine editable fields plus `status: 'confirmed'`; `source: 'manual'` and `recurringId: null` are added only when creating. On validation failure dispatch `go-to` first, then `set-errors`.

- [ ] **Step 7: `FilterSheet.tsx` (B9, B13).** Reset calls `setFilters({ ...DEFAULT_FILTERS, minAmount: undefined, maxAmount: undefined, startDate: undefined, endDate: undefined })`. `open()` seeds `draft` with `period: ui.activePeriod`.

- [ ] **Step 8: Totals (B10, B11).** `HeroCard`: the budget ring's `used` is `monthSpend(allExpenses)`, not the period total. `DonutChart` shows `total ?? bucketSum` in the centre; `HeroCard` and `reports.tsx` pass their real total.

- [ ] **Step 9: Verify.** `npm run smoke:data && npm run check` → exit 0.

- [ ] **Step 10: Review, then commit** — `fix: amount entry, duplicate saves, filter reset, edit provenance and budget/donut totals`.

---

### Task 4: Capture compliance (A4, A5, A8, SMS opt-in)

**Files:**
- Create: `lib/notifications/consent.ts`
- Modify: `lib/types.ts`, `lib/domain/settings.ts`, `lib/notifications/allowlist.ts`, `lib/notifications/queue.ts`, `lib/notifications/__smoke__/captureSmoke.ts`, `lib/notifications/syncAllowlist.ts`, `lib/notifications/drain.ts`, `lib/notifications/diagnostics.ts`, `app/(app)/settings.tsx`, `app/(app)/notification-apps.tsx`, `components/dashboard/NotificationAccessSetup.tsx`, `modules/nook-notification-listener/android/src/main/AndroidManifest.xml`, `…/NookNotificationListenerService.kt`, `…/NookNotificationListenerModule.kt`

**Interfaces:**
- Produces:
  - `Settings.smsCaptureEnabled: boolean` (default `false`)
  - `allowlist.ts`: `SMS_PACKAGES: ReadonlySet<string>` = `com.google.android.apps.messaging`, `com.samsung.android.messaging`; `effectivePackages(s: Pick<Settings, 'notificationCaptureEnabled' | 'smsCaptureEnabled' | 'notificationPackages'>): string[]`
  - `queue.ts`: `rejectRecord(reason: string, line: string): string`
  - `drain.ts`: `clearCaptureFiles(): Promise<void>`
  - `consent.ts`: `confirmCaptureConsent(): Promise<boolean>`, `confirmSmsConsent(): Promise<boolean>`

- [ ] **Step 1: Add failing checks to `captureSmoke.ts`.**

```ts
const base = { notificationCaptureEnabled: true, smsCaptureEnabled: false, notificationPackages: [] };
effectivePackages({ ...base, notificationCaptureEnabled: false }) → []
effectivePackages(base) includes 'com.phonepe.app'
effectivePackages(base) excludes every SMS_PACKAGES entry
effectivePackages({ ...base, smsCaptureEnabled: true }) includes both SMS_PACKAGES entries
effectivePackages({ ...base, notificationPackages: ['com.google.android.apps.messaging', 'com.foo.bank'] })
  includes 'com.foo.bank', excludes 'com.google.android.apps.messaging'   // no back door past SMS consent
effectivePackages(base) is sorted and has no duplicates

rejectRecord('unparsed', '{"packageName":"com.x","title":"T","body":"secret 1234","postTime":1}')
  → 'reason=unparsed pkg=com.x'
rejectRecord('json_parse', 'not json') → 'reason=json_parse pkg=unknown'
```

Run `npm run smoke:capture`. Expected: FAIL.

- [ ] **Step 2: Implement `SMS_PACKAGES`, `effectivePackages`, `rejectRecord`; add the setting and its default.** `ALLOWED_PACKAGES` itself is unchanged. Run → PASS.

- [ ] **Step 3: JS pipeline.**
  - `syncAllowlist.ts` writes `JSON.stringify(effectivePackages(settings))` (so `[]` when capture is off).
  - `drain.ts`: passes `effectivePackages(settings)` as `extraPackages`; skips lines whose package is in `SMS_PACKAGES` while `smsCaptureEnabled` is false; reject lines are `rejectRecord(reason, line)`; new `clearCaptureFiles()` empties the queue and rejects files.
  - `diagnostics.ts` `buildDiagnosticsReport`: remove the `--- queue (JSONL) ---` section (the `queueSize` line stays).

- [ ] **Step 4: Consent (`consent.ts`).** Each function resolves from an `Alert.alert` with buttons `No thanks` (false, also on dismiss) and `I agree` (true). Exact copy:

  Capture — title `Turn on auto-capture?`:
  > Alcove will read the text of notifications posted by your payment and banking apps to detect transactions (amount, merchant, date and time).
  >
  > • Reading happens only on this phone. Nothing is uploaded or shared.
  > • The notification text is saved as the note on each detected expense, and is included if you export to CSV.
  > • Notifications from other apps are ignored.
  >
  > You can turn this off any time in Settings.

  SMS — title `Also capture from SMS?`:
  > Many banks send alerts by SMS. If you turn this on, Alcove will read each SMS notification shown by your messaging app to check whether it is a transaction.
  >
  > • Checked only on this phone. Nothing is uploaded or shared.
  > • Messages that are not transactions are discarded after checking; their text is not kept.
  > • The text of transaction messages is saved as the note on the detected expense.
  >
  > You can turn this off any time in Settings.

- [ ] **Step 5: `settings.tsx`.** Capture toggle on → `confirmCaptureConsent()`; only on `true` save the setting, then `syncAllowlist()`. Off → save `{ notificationCaptureEnabled: false, smsCaptureEnabled: false }`, `syncAllowlist()`, `clearCaptureFiles()`. New row under it, shown only while capture is on: label `Capture from SMS`, hint `Bank alerts that arrive as text messages. Off unless you turn it on.`, same on/off pattern with `confirmSmsConsent()`. If `syncAllowlist()` rejects, alert `Could not update capture settings` and revert the setting.

- [ ] **Step 6: Kotlin service.**
  - `currentAllowlist()`: file missing, empty array, or parse error ⇒ `emptySet()`. Delete `BUILTIN_ALLOWLIST`.
  - `onNotificationPosted`: if the allowlist is empty return immediately, before any logging.
  - Before appending: if the queue file is larger than `256 * 1024` bytes, log `POSTED pkg=$pkg decision=dropped reason=queue_full` and return.
  - Remove `title=…` from both debug-log lines.
  - Update the class KDoc to match.

- [ ] **Step 7: Battery (A8).** Delete the `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS` line from the module manifest. `requestIgnoreBatteryOptimizations` starts `Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS` with no data URI. `NotificationAccessSetup.tsx` step: body `Tap below, switch the list to “All apps”, find Alcove and choose “Don't optimise”.`, CTA `Open battery settings`. `notification-apps.tsx`: button label `Battery settings`; built-in hint `Major UPI apps, banks and card issuers. SMS is a separate switch in Settings.`; SMS packages are filtered out of the "Apps seen" list.

- [ ] **Step 8: Verify.** `npm run smoke:capture && npm run smoke:parser && npm run check` → exit 0. `grep -rn "REQUEST_IGNORE_BATTERY_OPTIMIZATIONS\|BUILTIN_ALLOWLIST" modules` → no output. Kotlin is compiled only by an EAS build: record `NOT_EXECUTED` for it in the journal.

- [ ] **Step 9: Review, then commit** — `feat: consent-gated capture, SMS opt-in, and a native listener that honours the off switch`.

---

### Task 5: Name, launch config, copy (A1–A3, A6, A7, B15)

**Files:**
- Create: `constants/links.ts`, `docs/privacy-policy.md`
- Modify: `app.json`, `eas.json`, `lib/featureFlags.ts`, `lib/auth-context.tsx`, `lib/export.ts`, `app/index.tsx`, `app/(auth)/_layout.tsx`, `app/(auth)/login.tsx`, `app/onboarding.tsx`, `app/(app)/settings.tsx`, `app/(app)/notification-apps.tsx`, `components/dashboard/NotificationAccessSetup.tsx`, `components/ui/NookMark.tsx`

**Interfaces:**
- Produces: `FLAGS.enableSignIn: false`; `PRIVACY_POLICY_URL` in `constants/links.ts` = `https://github.com/Sibichandru/Nook-Tracker-App/blob/main/docs/privacy-policy.md` (valid once that file is on the public repo's default branch; the human may replace it).

- [ ] **Step 1: Config.** `app.json`: `name` → `Alcove`, `android.package` → `com.sibichandru.alcove`. `eas.json` `production`: delete `distribution` and the `android.buildType` block; keep `autoIncrement`. Check: `node -e "const a=require('./app.json').expo,e=require('./eas.json').build.production;console.log(a.name,a.android.package,e.distribution,e.android)"` → `Alcove com.sibichandru.alcove undefined undefined`.

- [ ] **Step 2: Sign-in off (A6, B15).** With `FLAGS.enableSignIn` false: `auth-context.tsx` starts as `{ user: null, initializing: false }` and skips Google configuration and the auth listener; `app/index.tsx` sends onboarded users to `/dashboard`; `app/(auth)/_layout.tsx` redirects to `/dashboard`; `settings.tsx` renders neither profile card nor Sign out.

- [ ] **Step 3: Name.** Every user-visible "Nook" → "Alcove" in `login.tsx`, `settings.tsx`, `NotificationAccessSetup.tsx`, `notification-apps.tsx`, `lib/export.ts` and the `NookWordmark` text. Check: `grep -rn "Nook" --include=*.tsx app components | grep -v -E "^app/dev/|import |NookMark|NookWordmark|NookLockup|NookLoadingScreen|NookNotification|^\S+:\s*(//|\*|/\*)"` → no output.

- [ ] **Step 4: Honest copy (A7) and links (A3).**
  - `login.tsx`: supporting text `Track every rupee in seconds.\nCategories, tags and budgets — kept on your phone.`; delete the three feature chips; footer becomes one tappable `Privacy Policy` link (`Linking.openURL(PRIVACY_POLICY_URL)`).
  - `onboarding.tsx` slide 3 body: `Local-first by design. Your expenses stay on this phone.`; a `Privacy Policy` text link under the button.
  - `settings.tsx`: new `About` section with a `Privacy policy` row; footer `` `Alcove v${Constants.expoConfig?.version ?? ''} · local-first` `` (`expo-constants`).

- [ ] **Step 5: `docs/privacy-policy.md`.** Plain-language policy for Alcove stating: no account and no data sent off the device in this version; expenses stored in a local database; optional notification capture — which apps, what is read, that text is kept as the expense note, SMS only if separately enabled, how to turn it off and revoke Notification Access; CSV export is user-initiated; uninstalling deletes everything; effective date 2026-12-18. Leave exactly one marked blank, `[contact email — to be filled in by the developer]`.

- [ ] **Step 6: Verify.** `npm run check && npm run smoke:dates && npm run smoke:data && npm run smoke:capture && npm run smoke:recurring && npm run smoke:parser` → exit 0.

- [ ] **Step 7: Review, then commit** — `feat: rename to Alcove, ship without sign-in, Play-ready build profile and honest copy`.

---

### Wrap-up (after Task 5)

- [ ] Whole-branch review (`git diff 3df1ae5..HEAD`) against the spec and the Review Focus list.
- [ ] Run the `refresh-knowledge-base` skill for unit `nook`; write `orchestration/handoffs/2026-12-18-play-readiness.md`; close the journal.
- [ ] Hand the human the device checklist (spec → Verification) and the "Your side" list (Firebase app for `com.sibichandru.alcove`, hosting the policy, Play Console, closed test).
