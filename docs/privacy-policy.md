# Tuckaway — Privacy Policy

Effective date: 2026-12-22

What changed: added feedback emails, diagnostics reports, the profile photo, what happens to exported files, and how long notification text is kept.

Tuckaway is an expense tracker made by Quiet Shelf ("the developer"). It keeps your data on your phone. This policy explains what the app does with your information.

## The short version

- Your transactions, budgets and settings are stored only on your phone. Tuckaway never uploads them.
- Signing in with Google is optional. Every feature works without it.
- If you never sign in, Tuckaway sends nothing to the developer or to any server. The only exceptions are things you start yourself: exporting your transactions, sharing a diagnostics report, or emailing the developer with Send feedback.
- If you sign in, your Google name, email address, profile photo link and an account ID are stored by Google Firebase Authentication so the app can recognise you. The app shows your name, email address and profile photo.
- Reading payment notifications (Capture) is optional and off until you agree to it. Notification text is checked on your phone. It leaves your phone only inside a CSV export that you choose to share, or if your phone copies app data to a new phone (see "Backups and new phones").
- Tuckaway shows no ads, and the developer collects no analytics or crash reports.
- Android's backup of app data is turned off for Tuckaway.
- Tuckaway is not meant for children.
- You can delete your account and your data at any time. See "Deleting your account and data" below.

## What stays on your phone

Everything you enter or import — transactions, categories, tags, budgets, recurring payments and settings — is kept in a local database on your phone. It is not sent anywhere unless you choose to export it. If you sign in, your sign-in session is also kept on your phone so you stay signed in.

If you turn on "Remind me to review", Tuckaway can show a notification when captured transactions are waiting for you. It shows only how many are waiting.

## Optional: Capture (reading payment notifications)

Capture is off until you turn on "Capture from notifications" in Settings and agree to it. It also needs Android's Notification access for Tuckaway.

- **Which notifications are read:** only those from the apps on Tuckaway's list. The list has common Indian UPI, banking and card apps, and the Amazon shopping app, listed as "Amazon (for Amazon Pay)". You can see the list under "Supported apps" on the Capture screen (Settings → Capture), and add other apps there.
- **Text messages:** notifications from the messaging apps on Tuckaway's list (Google Messages, Samsung Messages, OnePlus Messages, Truecaller, Microsoft SMS Organizer and your phone's built-in Messages app) are read only if you also turn on "Capture from SMS", which asks for your agreement separately. This includes anything else these apps post, such as missed-call alerts.
- **Other apps:** Tuckaway does not read notifications from apps that are not on the list. It notes only which app posted one and when, so the Capture screen can offer to add that app.
- **What is read:** the title and text (including the expanded text) of each notification from an app on the list or one you added.
- **Dropped at once:** if the text has no rupee amount (a number together with ₹, Rs or INR), it is dropped on your phone straight away and never stored.
- **Waiting to be checked:** the rest are saved in a private file on your phone until you next open Tuckaway. Tuckaway then checks each one and removes it from that file.
- **When a transaction is found:** it is added to your "to review" list. The notification's title and text are saved as its note, so you can see what was read.
- **When no transaction is found:** the text is deleted. Tuckaway keeps only which app it came from and why it was not used, for the diagnostics report.
- **Removing a "to review" item:** its note (the notification text) and merchant name are deleted. Its amount, date and time are kept as a hidden record, along with whether it was money in or out, its category and its payment method, so the same payment is not added again. Hidden records stay on your phone until you uninstall Tuckaway or clear its storage.
- **Keeping a "to review" item:** it becomes a normal transaction, note included. You can edit or clear the note. It stays until you delete it or uninstall the app. Deleting a transaction does not change CSV files you already exported.
- **Turning Capture off:** Tuckaway stops reading notifications at once. It deletes notifications still waiting to be checked, and its list of ones it could not use. Transactions you kept, and items still to review, are not deleted.

With Capture off, Tuckaway reads nothing, even if Notification access is still on. You can also turn off Notification access for Tuckaway in your phone's Android settings at any time.

## Diagnostics reports

The Capture screen has a "Share diagnostics" button. It creates a text report that contains:

- your phone's maker;
- whether Notification access is on, whether Android currently lets Tuckaway receive notifications, whether battery optimisation is off for Tuckaway, and when Capture last connected and last captured something;
- the apps on your capture list;
- for notifications Tuckaway could not use, the app and the reason;
- a log of which apps posted notifications while Capture was on (so it can show which other apps are on your phone), when, and whether each was captured or skipped.

It contains no notification text, amounts or transactions. The report is created only when you tap "Share diagnostics", and it goes only where you send it using your phone's share menu. A temporary copy of the report is kept in Tuckaway's private storage and removed the next time you export or share a report, or the next time Tuckaway starts. The log it is built from stays on your phone. When it grows past 64 KB, it is cleared and starts again.

## Exporting and importing

Settings → Export to CSV creates a file of your kept transactions: date, time, type, amount, category, merchant, payment method, note, tags, source, status and an internal ID. Notes of captured transactions can contain notification text.

The file is created only when you choose to export, and it goes only where you send it using your phone's share menu. Once you share it, that app or service handles it under its own policy. A temporary copy of the file is kept in Tuckaway's private storage and removed the next time you export or the next time Tuckaway starts.

Settings → Import from CSV reads a file you choose. It is read on your phone only.

## Optional: signing in with Google

You can sign in with your Google account after the welcome screens, or later from Settings. You don't have to.

- **What the app receives from Google:** your name, email address, a link to your profile photo and an account ID. Firebase Authentication also records when you created the account and when you last signed in.
- **Who stores it:** Firebase Authentication, a Google service, stores this on the developer's behalf. For security it also processes your IP address and device or browser information. See https://firebase.google.com/support/privacy
- **What it is used for:** to identify your account and to show your name, email address and profile photo in the app. Settings shows your name and email; the top of the main screen shows your photo and first name. To show the photo, the app downloads it from Google's servers.
- **What it is not used for:** signing in does not upload your transactions. There is no sync and no cloud backup.
- **Sharing:** it is not sold, not shared with anyone else and not used for advertising.
- **Security:** the data is encrypted in transit.
- **How long it is kept:** until you delete your account. Google then removes it from Firebase at once and from its backups within 180 days. Firebase keeps logged IP addresses for a few weeks.
- **Signing out:** signing out of Tuckaway does not delete your account.

## Feedback emails

Settings → Send feedback opens your email app with a message addressed to the developer. The message includes the app version. Nothing is sent unless you send the email yourself.

If you send it, the developer receives your email address and whatever you write or attach. Feedback emails are read only by the developer and used only to reply to you and to fix or improve Tuckaway. They are not shared or sold. If you ask, they are deleted within 30 days.

## Ads, analytics and tracking

Tuckaway shows no ads. The developer does not use any analytics, advertising or crash-reporting service and receives no usage data from the app, and Tuckaway does not track you across other apps or websites.

## Backups and new phones

Android's backup of app data is turned off for Tuckaway, so its data is not copied to your Google account's cloud backup. Some phones can still copy app data straight to a new phone during setup, and Tuckaway's data may be copied that way. To move your data yourself, export it to CSV and import it on the new phone.

## Children

Tuckaway is made for adults managing their own money. It is not meant for children.

## Deleting your account and data

**Your account.** If you signed in, you can delete your account in two ways:

- In the app: Settings → Delete account (at the bottom of Settings). If you signed out, sign in again with the same Google account first. This deletes your account record immediately; Google clears its backups within 180 days.
- Without the app: follow the steps on the [account deletion page](delete-account.md).

**Data on your phone.** You can delete single transactions in the app at any time. Uninstalling Tuckaway, or clearing its storage in Android settings, deletes everything it stored on your phone. Files you already shared to other apps are not affected. Deleting your account does not delete the data on your phone, because it was never on a server.

**Feedback emails.** Email the developer and ask. They are deleted within 30 days.

## Changes to this policy

If a future version changes how your data is handled, this policy will be updated and the effective date changed.

## Contact

Questions about this policy: email sibi.sibichandru@gmail.com
