# Nook — Play Store readiness: audit and fix plan

## Context

Nook (Expo SDK 54 / React Native 0.81, local-first SQLite, Android) has only shipped as a
sideloaded APK (v1.5–v1.7). The goal is a first Google Play release. This audit read the
config, data layer, notification-capture pipeline, native Kotlin module, auth and every
screen/component, and checked current Play policy. `tsc --noEmit` and `expo lint` pass
(exit 0); target SDK is already 36, which meets Play's requirement.

Not read, by project rule: `google-services.json`, `lib/firebase.ts`, `lib/db/seed.ts`,
`parserSmoke.ts`, `splitSmoke.ts`.

`[verified]` = confirmed in code or by running it. `[check]` = needs a device or Play Console to confirm.

## Decisions made (2026-12-18)

- **Rename the app to "Alcove"**, app ID `com.sibichandru.alcove`. Checked for Play name collisions among expense trackers only — not a trademark search.
- **No sign-in in v1** — hidden behind a flag; returns when sync/group splits ship.
- **Capture: payment/bank apps on with one consent; SMS is a separate opt-in, off by default.**
- **Scope now: Play blockers + data-correctness bugs.** Privacy hardening beyond what the consent text needs, and enhancements, are listed for later.

---

## Part 1 — Findings

### A. Blocks publishing

| # | Finding | Where |
|---|---------|-------|
| A1 | App ID `com.nook.app` is Barnes & Noble's "B&N NOOK App" on Play; IDs are globally unique and "NOOK" is their trademark. [verified] | `app.json:22` |
| A2 | Production profile builds an internal APK; Play needs an AAB. [verified] | `eas.json:17-23` |
| A3 | No privacy policy; "Terms & Privacy Policy" on login is untappable text. [verified] | `app/(auth)/login.tsx:130-135` |
| A4 | No prominent disclosure + explicit consent before reading notifications (Play User Data policy). [verified] | `app/(app)/settings.tsx:259-273` |
| A5 | Turning capture off does not stop the native service: it keeps writing every allowlisted notification (all SMS included) to disk, uncapped. [verified] | `NookNotificationListenerService.kt:129-237`, `lib/types.ts:117-127` |
| A6 | Sign-in creates an account → Play requires in-app + web account deletion; neither exists. [verified] | `lib/auth.ts` |
| A7 | Copy promises features that don't exist (Google sync, split with friends, smart insights, recurring detection, Drive backup). [verified] | `login.tsx:72-90`, `app/onboarding.tsx:34`, `settings.tsx:219-221` |
| A8 | `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS` + direct exemption dialog; Play limits this to a few app types. [check] | module `AndroidManifest.xml:2`, `NookNotificationListenerModule.kt:137-147` |
| A9 | Play Console: Data safety form, Financial features declaration, content rating, listing graphics (`store/` is empty); 12 testers × 14 days closed test if the account is personal and newer than 13 Nov 2023. | Play Console |

### B. Wrong numbers or lost data

| # | Finding | Where |
|---|---------|-------|
| B1 | Dates use the UTC day. In IST: "this month" = 30 Nov→31 Dec, "today" includes yesterday, an expense added at 02:00 gets yesterday's date, a daily recurring rule created before 05:30 generates two rows. [verified by running] | `lib/domain/periods.ts:27`, `charts.ts:14,74`, `dates.ts:6-10`, `transactionDraft.ts:34`, `components/addTxn/StepDetails.tsx:57`, `components/recurring/AddRecurringSheet.tsx:52`, `components/dashboard/charts/BarChart.tsx:20`, `components/dashboard/FilterSheet.tsx:227,234`, `app/(app)/reports.tsx:28,30`, `lib/export.ts:24` |
| B2 | Capture queue is emptied before its lines are processed — an error or kill mid-pass loses the rest. [verified] | `lib/notifications/drain.ts:127-130` |
| B3 | Recurring catch-up isn't transactional → duplicates after a kill. [verified] | `lib/store.ts:153-172` |
| B4 | A paused recurring rule vanishes after restart (only active rules are loaded) and can never be resumed or deleted; resuming back-fills the whole paused gap. [verified] | `lib/store.ts:199`, `app/(app)/recurring.tsx:34-36` |
| B5 | CSV import: row-by-row, no transaction, no duplicate check — re-importing an export doubles everything. [verified] | `settings.tsx:105-113` |
| B6 | DB open failure = loading screen forever; the rejected open promise is cached so nothing retries. [verified] | `app/_layout.tsx:73-78`, `lib/db/database.ts:38-42` |
| B7 | Deleting a category only deletes the category row. Expenses, budgets and recurring rules keep the dead id; the dialog claims they become "uncategorized". [verified] | `components/settings/CategoryManager.tsx:29`, `lib/db/repositories/categories.ts:95-98` |
| B8 | Editing or reviewing any transaction overwrites `source` with `'manual'` and clears `recurringId` — breaks notification dedupe and recurring links. [verified] | `components/addTxn/AddTxnSheet.tsx:113-115` |
| B9 | Filter "Reset" leaves min/max amount and custom dates active (store merges, reset omits those keys). [verified] | `FilterSheet.tsx:49-54,151-158`, `lib/store.ts:350-351` |
| B10 | Budget ring compares the *selected period and filters* total against the *monthly* budget (Year view → "1200% used"). [verified] | `components/dashboard/HeroCard.tsx:64,126` |
| B11 | Donut "TOTAL" sums only the top 6 categories. [verified] | `components/dashboard/charts/DonutChart.tsx:21` |
| B12 | No double-tap guard on Save: two taps create two expenses / rules / budgets / categories. `Button` already has an unused `loading` prop. [verified] | `AddTxnSheet.tsx:91-130`, `AddRecurringSheet.tsx:104-134`, `BudgetEditor.tsx:75-100`, `AddCategorySheet.tsx:95-107` |
| B13 | Applying any filter resets the dashboard period to Month; save-time validation errors are wiped before they show. [verified] | `FilterSheet.tsx:84,147`, `components/addTxn/sheetState.ts:88` |
| B14 | Amount field round-trips through a number, so typing decimals depends on no re-render between keystrokes. [check on device: type 12.50] | `components/addTxn/StepAmount.tsx:75-80` |
| B15 | Guests are sent to login on every cold start; settings footer says "v1.5". [verified] | `app/index.tsx:24`, `settings.tsx:472` |

### C. Later (not in this round)

- Duplicate check is per-minute (`drain.ts:90-101`): drops a real second payment in the same minute, and lets UPI-app + bank-SMS reports of one payment through twice.
- Parser: expense verbs win over income verbs, first amount wins, "will be debited"/OTP/promo texts can become pending rows (`parser.ts:35-67`).
- Money is float `REAL`; amounts display with paise hidden (`currency.ts:23`) so rows don't add up to totals.
- Reject (✕) on a pending row is one 28dp tap with no undo; the sheet says "restore it later from search" but search hides rejected rows (`PendingRow.tsx:66-75`, `search.tsx:70`).
- Trend % compares filtered period-to-date against the unfiltered full previous period (`dashboard.tsx:107-122`).
- Per-category budgets and "Warn at" are stored but never used; recurring rules can't be edited; `nextOccurrence` never advances.
- Sheets use non-scrolling `BottomSheetView` — the recurring form likely overflows small screens; nothing accounts for the bottom system inset under edge-to-edge. [check on a 3-button-nav phone]
- Touch targets under 48dp (Chip, SegmentedControl, Toggle, `sm` Button, swatches, pending ✕/✓) and low-contrast `inkSoft` text — Play's pre-launch accessibility scan will flag these.
- Transactions list isn't virtualised; all expenses are held in memory.
- Raw notification text at rest (queue, debug-log titles, expense notes), Android cloud-backup of those files [check], unused default permissions, no error boundary or crash reporting.
- Unused packages: `expo-auth-session`, `expo-web-browser`, `expo-symbols`, `expo-image`, `@react-navigation/bottom-tabs`, `@react-navigation/elements`, `react-native-web`, `react-dom`. Dead settings: `currency`, `dateFormat`, `defaultChart`.
- Enhancements: backup/restore, app lock, app names instead of package names on the Capture screen, income/net totals, search by category/tag/amount, undo delete, "delete all my data".

---

## Part 2 — What gets built now

Four tasks, each under the 20-file budget, each its own local commit on
`orch/play-readiness-20261218`. That branch starts from the current uncommitted
filter/recurrence work, which is committed first on its own branch (your approval of this
plan covers that commit; nothing is pushed).

### Task 1 — Local dates (B1)

- `lib/domain/dates.ts`: export `toISODate(d)` (local `getFullYear/getMonth/getDate`) and `parseISODate(iso)`. Delete the private copies in `lib/domain/recurring.ts:26-31` and `parser.ts:82-87`; import these instead (same `.ts`-suffix import style `parser.ts` already uses so the node smoke runner still works).
- Replace `toISOString().slice(0,10)` / `new Date('YYYY-MM-DD')` at every site listed in B1.
- New `lib/domain/__smoke__/datesSmoke.ts` + `smoke:dates` script, run under `TZ=Asia/Kolkata` and `TZ=America/Los_Angeles`: `rangeFor('month')` starts on the 1st, `rangeFor('day')` is one day, `emptyDraft` at 02:00 returns the local date.

### Task 2 — Data integrity (B2–B15)

- `drain.ts`: process lines first; afterwards re-read the file and write back only what was appended since (`current.slice(contents.length)` when it still starts with what was read). A failed pass leaves the queue intact; `alreadyImported` covers re-processing.
- `store.ts` `materializeRecurring`: one `db.withTransactionAsync` per rule (same pattern as `database.ts:64`). `hydrate` loads `RecurringRepo.list()`.
- `recurring.tsx` resume: before re-activating, advance `lastGenerated` past everything that fell due while paused (`computeOccurrences` as of yesterday, take the last), so nothing back-fills. Case added to `recurringSmoke.ts`.
- `store.ts` new `importExpenses(rows)`: skip rows matching an existing `date|time|amount|type|merchant`, insert the rest in one transaction, one state update. `settings.tsx` calls it and reports added/skipped counts.
- `database.ts`: clear `openingPromise` on failure. `app/_layout.tsx` `HydrationGate`: error state with a Retry button.
- `categories.ts` `delete`: one transaction — expenses and recurring rules → `'uncategorized'`, delete that category's budgets, delete the category. `store.deleteCategory` mirrors it in state and clears `ui.activeCategoryFilter`.
- `AddTxnSheet.tsx`: send `source`/`recurringId` only on create; `saving` state → `Button loading`. Same guard in `AddRecurringSheet`, `BudgetEditor`, `AddCategorySheet`.
- `FilterSheet.tsx`: Reset passes explicit `undefined` for amount/date keys; draft period seeded from `ui.activePeriod`. `sheetState.ts`: `go-to` keeps errors.
- `HeroCard.tsx`: budget `used` = confirmed spend in the current calendar month. `DonutChart`: total passed in.
- `StepAmount.tsx`: only if the device check fails — keep the typed text in local state.
- `app/index.tsx` → dashboard (see Task 4 flag); version label from `expo-constants`.

### Task 3 — Capture compliance (A4, A5, A8, SMS opt-in)

- `lib/types.ts` / `domain/settings.ts`: `smsCaptureEnabled: false` (settings are one JSON row — no migration).
- `allowlist.ts`: move the SMS package into `SMS_PACKAGES`; one `effectivePackages(settings)` helper used by `syncAllowlist.ts` and `drain.ts`.
- `syncAllowlist.ts`: writes `[]` when capture is off. Called from both toggle handlers in `settings.tsx`; turning capture off also empties the queue and rejects files.
- `NookNotificationListenerService.kt`: missing, empty or unparsable allowlist ⇒ capture nothing (delete `BUILTIN_ALLOWLIST`); skip the write when the queue file exceeds 256 KB.
- Consent: turning either toggle on shows an `Alert` with the full disclosure and "No thanks" / "I agree"; the setting flips only on agree. Text states what is read, that it stays on the phone, that the notification text is kept as the expense note, and how to turn it off.
- So that text is true: `drain.ts` rejects keep reason + package only (no message body); `diagnostics.ts` share report drops the raw queue body.
- Battery: remove the permission from the module manifest; `requestIgnoreBatteryOptimizations` opens `ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS`; step copy in `NotificationAccessSetup.tsx` updated. `notification-apps.tsx`: "always captured" copy corrected.

### Task 4 — Launch config, name, copy (A1–A3, A6, A7)

- `app.json`: `name` → `Alcove`, `android.package` → `com.sibichandru.alcove`. `slug` and `scheme` stay (internal; `slug` is tied to the EAS project). `eas.json` production: remove `distribution` and `buildType`.
- Display strings → "Alcove": `login.tsx`, `settings.tsx`, `NotificationAccessSetup.tsx`, `notification-apps.tsx`, `lib/export.ts`, `NookWordmark` in `components/ui/NookMark.tsx`. Code identifiers, DB name and storage keys are untouched. The icon has no wordmark, so it carries over.
- `lib/featureFlags.ts`: `enableSignIn: false`. `app/index.tsx` and `app/(auth)/_layout.tsx` route to the dashboard; `auth-context.tsx` skips Google/Firebase setup; `settings.tsx` hides the profile card and Sign out.
- Onboarding/login/settings copy rewritten to what ships. Privacy-policy link (RN `Linking`) in Settings and onboarding.
- I draft the privacy policy text; you host it and give me the URL.

### Your side (cannot be done from the repo)

1. Optional but wise: a quick trademark lookup for "Alcove" in finance apps before the listing goes live.
2. Firebase console: add an Android app with ID `com.sibichandru.alcove`, download `google-services.json`, replace the local file and the `GOOGLE_SERVICES_JSON` EAS secret — the build fails on a package mismatch otherwise.
3. Play Console: create the app, start the closed test, fill Data safety (v1: nothing leaves the device — please confirm `lib/firebase.ts` does not initialise Analytics, I could not read it), Financial features, content rating, listing.
4. Existing sideloaded users: export CSV from the old app, import in the new one.

## Verification

- After each task: `npm run check`; `npm run smoke:parser` (Tasks 1, 3); `npm run smoke:recurring` (Tasks 1, 2); `npm run smoke:dates` (Task 1).
- Independent review of each task's diff before its commit.
- One EAS preview build after Task 3 (native change), tested on the phone:
  add an expense after midnight and check Today / This month; type ₹12.50; toggle capture
  off, receive a payment notification, confirm the queue file stays empty; kill the app
  mid-drain and reopen; import the same CSV twice; pause a rule, restart, resume;
  delete a category that has expenses and a budget; double-tap Save.
- Production AAB to the internal-testing track before the closed test.

## Process

- Session journal and handoff are written when implementation starts (plan mode blocked them); KB refreshed for unit `nook` at the end.
- This file is saved as `docs/superpowers/specs/2026-12-18-play-readiness-design.md` and expanded into step-level tasks with the writing-plans skill as the first step after approval.

---

## Addendum — decisions made during execution (2026-12-18)

These were decided by the executing agent without stopping to ask. Each is reversible; the cost of being wrong is noted.

1. **Native Firebase wiring removed for v1.** `android.googleServicesFile`, the google-signin plugin entry and `app.config.js` are gone (last present at tag `v1.7`). Supersedes "Your side" step 2 above: no Firebase registration for the new app ID is needed for this release. Restore all three when `FLAGS.enableSignIn` is turned back on. *If wrong:* the first EAS build shows it; restore from git.
2. **Android cloud backup disabled** (`android.allowBackup: false`). Needed for "Nothing is uploaded or shared", "stay on this phone" and "uninstalling deletes everything" to be true. *If wrong:* no OS-level restore on a new phone until a backup feature ships; one line to revert.
3. **Capture consent bullet reworded:** "Notifications from other apps are not read. Alcove only notes which app posted one, so you can add that app to the list." The app-name log feeds the "Apps seen" picker. *If wrong:* reword, or remove the log line and the picker.
4. **Rejecting a notification detection deletes its message text**, and the reject dialog no longer promises restore from search. *If wrong:* a rejected detection cannot be recovered with its original text.
5. **SMS gate widened to seven messaging apps** (Google Messages, Samsung Messages, `com.android.mms`, `com.android.messaging`, `com.oneplus.mms`, `com.truecaller`, `com.microsoft.android.smsorganizer`). Package names are from general knowledge, not verified on devices. *If wrong:* an unlisted SMS app can still be added from "Apps seen" without the SMS consent.
6. **Turning SMS off keeps the queue** (only turning capture off clears it), so payment-app captures not yet imported are not dropped.
7. **Allowlist is synced at launch even when capture is off**, so the native service cannot keep capturing after a settings reset.
8. **Budget and recurring amount fields are sanitised** like the main amount field.
9. **Onboarding slide 2** now reads "Set a monthly budget and see how much of it you've used."
10. Process: work ran in the existing checkout (no worktree); fixes are extra local commits, never amends — tasks have 1–3 commits each.

Not executed anywhere: an Android build, the Kotlin compile, anything on a device.

## Addendum 2 — security and Play re-check (2026-12-22)

A second pass over the whole repo before the first push. Checked: secrets and protected files in everything being pushed (none), the generated Android manifest (no restricted permission, no `QUERY_ALL_PACKAGES`, no foreground service, no exact alarms, backup off), the native listener, SQL (all values bound), deep links (no route reads parameters; `/dev/*` redirects while `enableDevRoutes` is off), logging (no notification text), and the reminder notification (count only).

Fixed in this pass:

1. **Firebase is no longer loaded at all while sign-in is off.** `lib/auth-context.tsx` and `lib/auth.ts` import `./firebase` on demand, so nothing evaluates it with `FLAGS.enableSignIn` false. This replaces the earlier "confirm `lib/firebase.ts` starts nothing at import" request.
2. **Three unused Android permissions blocked** (`SYSTEM_ALERT_WINDOW`, `READ_EXTERNAL_STORAGE`, `WRITE_EXTERNAL_STORAGE`). Left: `INTERNET`, `VIBRATE`, `POST_NOTIFICATIONS`, `RECEIVE_BOOT_COMPLETED`, `ACCESS_NETWORK_STATE`. *If wrong:* the first build or the export/import check on a phone shows it; delete `android.blockedPermissions`.
3. **CSV export guards against formula injection.** Text cells starting with `=`, `+`, `-`, `@`, tab or CR get a leading apostrophe; import strips it, so a round trip is exact.
4. **Privacy policy contact** is the repository's issues page instead of a blank email. Replace with an email if you prefer.

Still open, by design: `INTERNET` stays (dev builds need it); the Web OAuth client ID in `lib/auth.ts` is public by design and was already in the repository; `npm audit` was not run (it would send the dependency list to the registry) — run it yourself before release.

## Addendum 3 — renamed to Tuckaway (2026-12-22)

The owner chose "Tuckaway" over "Alcove". App name is now `Tuckaway` and the app ID is
`com.quietshelf.tuckaway`. Display strings, export file names and the public docs were updated.
`slug`, `scheme`, code identifiers, the DB name and storage keys are unchanged. Earlier sections of
this document and the plan still say "Alcove"; read them as "Tuckaway".

The name was checked by web search for same-name apps only. No trademark search was done.

The owner also chose "Quiet Shelf" as the developer/organisation name, so the app ID uses the
`com.quietshelf` prefix. The public docs name Quiet Shelf as the developer.
