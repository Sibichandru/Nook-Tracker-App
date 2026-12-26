# Tuckaway: Play Store listing draft

For the developer. Paste these into Play Console → Grow users → Store presence → Store listings. Every claim below is something the app does today. If the app changes, change this text with it. Items marked **unverified** could not be confirmed from documentation.

Play's limits: app name 30 characters, short description 80, full description 4,000. Release notes are limited to 500 characters per language (**unverified**).

## App name

```text
Tuckaway
```

8 characters. Keep it exactly "Tuckaway": the privacy policy and the account-deletion page use that name, and Play wants the deletion page to match the listing. If you want a longer name later, "Tuckaway: Expense Tracker" is 25 characters; update both public pages to match.

## Short description

```text
Private expense tracker. Can find UPI and bank payments for you to review.
```

74 characters.

## Full description

```text
Tuckaway is a simple expense tracker that keeps your data on your phone.

Add transactions quickly
Enter an amount and pick a category. Add a merchant, payment method, note or tags if you like. Record money coming in as well as money going out. Amounts are shown in Indian rupees (₹).

Budgets
Set a monthly budget for all your spending, or one for each category, and see how much is left this month.

Recurring payments
Add rent, subscriptions and other regular payments once: daily, weekly or monthly. Tuckaway adds each payment to your list when it falls due.

Reports and search
See your spending by category for the last 7 days, 30 days, or 3, 6 or 12 months, and how it changed over the last six months. Search and filter all your transactions.

Optional: capture payments from notifications
Tuckaway can read the notifications from your UPI, banking and card apps, pick out payments in rupees, and put them on a "to review" list. Nothing counts in your totals until you confirm it, and you can edit or remove anything it finds.
• Capture is off until you turn it on in Settings and agree.
• It needs Android's notification access, which you grant yourself in Android settings.
• It reads notifications only from the apps on its list and any apps you add. Notifications without a rupee amount are dropped straight away.
• Bank alerts that arrive as text messages are a separate switch, also off until you turn it on.
• Notification text is checked on your phone and is not uploaded.
• Capture only understands notifications in Indian rupees, and it can miss a payment when a bank words its message differently. You can always add a transaction by hand.
• If you like, Tuckaway reminds you when payments are waiting for review.

Your data stays on your phone
Your transactions are stored only on your phone. There is no cloud sync and no cloud backup, so uninstalling Tuckaway deletes your data. Export your transactions to a CSV file whenever you want a copy, and import a Tuckaway CSV file on a new phone.
No ads. No analytics.

Signing in is optional
Every feature works without an account. If you sign in with Google, Tuckaway shows your name and photo, and your transactions still stay on your phone. You can delete your account from Settings at any time.

Make it yours
Light and dark themes, a choice of accent colours, your own categories, and a compact or comfortable layout.
```

2,417 characters (limit 4,000).

What it deliberately does not say: no sync, backup, "insights" or "automatic" logging, and no bank or app brand names. "No analytics" rests on two things, `lib/firebase.ts` starts only the Firebase app and sign-in (checked on 2026-12-26), and builds other than the development profile are set up to leave the dev client out (step 6 of the checklist's "First release on Play"; confirm it on the first build). Drop that line if either turns out not to be true.

## What's new (first release)

```text
First release on Google Play. Add transactions, set monthly budgets, track recurring payments and see reports. Optional Capture finds UPI and bank payments in your notifications for you to review. Your data stays on your phone.
```

227 characters.

## Category and tags

- App or game: App.
- Category: Finance.
- Tags: Play offers a fixed list (up to five). Pick the closest to budgeting, expense tracking and personal finance (**unverified**: the exact tag names on Play's list).

## Contact details

| Field | Value |
|---|---|
| Email (required, shown publicly) | quietshelf.org@gmail.com |
| Website | https://quietshelf-a100c.firebaseapp.com |
| Phone | Leave empty; it would be public |
| Privacy policy (App content) | https://quietshelf-a100c.firebaseapp.com/privacy-policy |
| Account deletion URL (Data safety) | https://quietshelf-a100c.firebaseapp.com/delete-account |

## Graphics to produce

| Item | Requirement | Notes |
|---|---|---|
| App icon | 512 × 512 px, 32-bit PNG with alpha, up to 1,024 KB | Ready at `store/icon-512.png`: the launcher icon's artwork as a full square. Play rounds the corners itself (**unverified**). `npm run icons` rebuilds the launcher icons from `assets/brand/`; remake this file from `assets/images/icon.png` if the artwork changes |
| Feature graphic | 1024 × 500 px, JPEG or 24-bit PNG, no alpha | Ready at `store/feature-graphic.png`: the icon, "tuckaway" and "Your spending, on your phone." on the brand green. To change it, edit `store/feature-graphic.html` and re-render it with headless Chrome at 1024 × 500 (add `--allow-file-access-from-files` so the fonts load), then remove the alpha channel |
| Phone screenshots | 2 to 8, PNG or JPEG, 9:16 portrait, each side 320–3,840 px, long side at most 2.3 × the short side | Take them on the phone at its own resolution. At least four, 1,080 px or wider, may be needed for Play to feature the app |

Screenshot rules:

- Use made-up sample data only: no real names, bank names, account numbers or notification text. Add sample transactions by hand, or import a sample CSV through Settings → Import from CSV.
- Show the real app. Don't show features it doesn't have.
- Play has no caption field, but asks for alt text (up to 140 characters) with each screenshot: use the captions below. If you draw a tagline on the image, keep it under 20% of the image.

Suggested six screenshots, in this order:

| # | Screen | What to show | Caption |
|---|---|---|---|
| 1 | Dashboard | A month of sample transactions and the month's spending | See this month's spending at a glance |
| 2 | Add a transaction | The amount step of the add sheet | Add a transaction in seconds |
| 3 | Dashboard, to-review list | Two or three captured payments waiting for review | Optional: payments from your notifications wait for your review |
| 4 | Budgets | An overall budget and two or three category budgets | Set a monthly budget, overall or per category |
| 5 | Reports | "By category" and "Last 6 months" | See where the money went |
| 6 | Settings | The "Not signed in" card and the Notifications section with "Capture from notifications" | Capture and sign-in are optional. Your data stays on your phone |

Screenshot 3 needs captured items, which are hard to fake cleanly. Real captures show real names. A local development build with `enableDevRoutes` and `enableDevPending` turned on in `lib/featureFlags.ts` adds sample items, but they name real brands too; never commit or ship those two switches. If you can't get a clean screenshot 3, use the Recurring screen instead, with the caption "Add regular payments once".
