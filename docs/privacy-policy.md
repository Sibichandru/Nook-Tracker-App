# Tuckaway — Privacy Policy

Effective date: 2026-12-22

Tuckaway is an expense tracker made by Quiet Shelf ("the developer"). It keeps your data on your phone. This policy explains what the app does with your information.

## The short version

- Signing in with Google is optional. Every feature works without it.
- If you never sign in, nothing leaves your phone. Nothing is sent to the developer or to any server.
- If you sign in, your Google name, email address, profile photo link and an account ID are stored by Google Firebase Authentication so the app can recognise you.
- Your expenses stay on your phone either way. They are never uploaded.
- Android's cloud backup of app data is turned off for Tuckaway.
- You can delete your account and your data at any time. See "Deleting your account and data" below.

## What Tuckaway stores

Everything you enter — expenses, categories, tags, budgets, recurring expenses and settings — is kept in a local database on your phone. It never leaves your phone unless you choose to export it.

## Optional: capturing expenses from notifications

If you turn it on, Tuckaway can log expenses automatically from notifications.

- **Which apps:** a built-in list of payment and banking apps, plus any app you add yourself. Notifications from other apps are not read. Tuckaway does note which app posted a notification from an app that isn't on the list, so you can add it to the list if you want.
- **What is read:** the text of notifications from the apps on that list is read on your phone to detect transactions.
- **What is kept:** the text is saved as the note on each detected expense. That note is included if you export your expenses to CSV.
- **SMS:** notifications from your messages app are read only if you separately turn that on. Messages that are not transactions are discarded without keeping their text.
- **Diagnostics:** the app can produce a diagnostics report about captured notifications. It is shared only when you choose to share it.

Capture is off until you agree to it. You can turn it off at any time in Tuckaway's Settings. To stop Tuckaway reading notifications completely, revoke Notification Access in your phone's Android Settings.

## Optional: signing in with Google

You can sign in with your Google account when you first open Tuckaway, or later from Settings. You don't have to.

- **What we receive from Google:** your name, email address, profile photo link and an account ID. Firebase Authentication also records when you created the account and when you last signed in.
- **Who stores it:** Firebase Authentication, a Google service, stores this on the developer's behalf. For security it also processes your IP address and device or browser information. See https://firebase.google.com/support/privacy
- **What it is used for:** to identify your account and to show your name and email in the app.
- **Sharing:** it is not sold, not shared with anyone else and not used for advertising.
- **Security:** the data is encrypted in transit.
- **How long it is kept:** until you delete your account.
- **Signing out:** signing out of Tuckaway does not delete your account.

Signing in does not upload your expenses. They stay on your phone.

## Exporting your data

Exporting to CSV happens only when you ask for it. The file goes wherever you choose to send it, using your phone's share menu. Once you share it, that app or service handles it under its own policy.

## Deleting your account and data

**Your account.** If you signed in, you can delete your account in two ways:

- In the app: Settings → Delete account. This deletes your account record immediately.
- Without the app: follow the steps at https://github.com/Sibichandru/Nook-Tracker-App/blob/main/docs/delete-account.md

**Data on your phone.** Uninstalling Tuckaway deletes all the data it stored on your phone. Because Android's cloud backup is disabled for Tuckaway, no copy is left behind in a backup. Deleting your account does not delete this data, because it was never on a server.

## Changes to this policy

If a future version changes how your data is handled, this policy will be updated and the effective date changed.

## Contact

Questions about this policy: open an issue at https://github.com/Sibichandru/Nook-Tracker-App/issues or email sibi.sibichandru@gmail.com
