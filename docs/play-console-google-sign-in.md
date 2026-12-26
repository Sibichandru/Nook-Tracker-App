# Play Console and Firebase checklist: Google sign-in

For the developer. Not for end users. Items marked **unverified** could not be confirmed from documentation. The "First release on Play" section walks through the whole first upload; the listing text is in [store-listing.md](store-listing.md).

## What you need to do in Firebase

1. Open the Quiet Shelf Firebase project (`quietshelf-a100c`). The Web client ID in `lib/auth.ts` and the web app config in `lib/firebase.ts` must both come from this project. Go to Project settings → Your apps → Add app → Android.
2. Enter package name `com.quietshelf.tuckaway`. Register the app. Skip the `google-services.json`, Gradle plugin and Firebase BoM steps the console shows next; this app does not use them.
3. Add the SHA-1 and SHA-256 fingerprints of the EAS upload keystore. Run `eas credentials -p android`, choose the build profile, and read the fingerprints listed (**unverified**; fallback: `keytool -list -v -keystore <file>`).
4. After you create the app in Play Console and upload the first bundle, open the Play app signing page (type "Play app signing" in Play Console's search box). New apps use hybrid signing with Google-generated keys, which lists fingerprints for three keys under App signing key. Copy the SHA-1 and SHA-256 of every key listed. Whether this is visible before the first upload is **unverified**.
5. Come back to Firebase → Project settings → your Android app → Add fingerprint, and add every Play app signing fingerprint from step 4. If you skip this, sign-in fails for testers with `DEVELOPER_ERROR` (code 10).
6. Go to Authentication → Sign-in method → Google. Enable it and choose a support email. Save.
7. The downloaded `google-services.json` is **not needed** by the app. Do not commit it.

If you use a different Firebase project instead, change two things by hand: the Web client ID constant in `lib/auth.ts`, and the web config in `lib/firebase.ts`.

## Public pages (Firebase Hosting)

The home page, privacy policy and account-deletion page are served free from Firebase Hosting. They are built from `docs/privacy-policy.md` and `docs/delete-account.md` each time you deploy.

1. Sign in once: `npx firebase-tools login` (add `--no-localhost` if no browser opens on this machine).
2. Deploy: `npx firebase-tools deploy --only hosting`. Needs Python 3 with the `markdown` package.
3. Open `https://quietshelf-a100c.firebaseapp.com`, `/privacy-policy` and `/delete-account` and check each loads.
4. Redeploy whenever you edit either Markdown file. Settings (Privacy policy, How to delete your account), the onboarding screen and the sign-in screen (Privacy policy) link to these pages.

## Google Auth Platform (OAuth consent screen)

1. Open Google Cloud console for the Firebase project → Google Auth Platform.
2. Set User type to External and publishing status to In production.
3. Fill in the app name, user support email and developer contact email.
4. Under Branding, set Application home page to `https://quietshelf-a100c.firebaseapp.com` and Application privacy policy link to `https://quietshelf-a100c.firebaseapp.com/privacy-policy`. Both fields are required. Leave the terms of service link and the logo empty. `quietshelf-a100c.firebaseapp.com` is already listed under Authorized domains. Deploy the public pages first (see Public pages above) so the links work.
5. The app uses only the basic scopes (openid, email, profile). Do not add scopes under Data Access. Check Verification Center for the current status; Google's pages disagree on whether a basic-scope app in production needs any verification (**unverified**).

## Build and test

1. A preview build installed directly uses the EAS keystore fingerprint.
2. A build delivered by a Play closed test uses the Play app signing fingerprints.
3. Run this checklist on a real phone. Button names are the ones in the app today; if a later change renames one, look for the button in the same place.

| Step | Expected result |
|---|---|
| First launch | Onboarding (three screens), then the sign-in screen with "Not now" |
| Tap "Not now" | Dashboard opens. The app never asks again on later launches |
| Onboarding, sign-in screen or Settings → Privacy policy | The hosted privacy policy opens |
| Settings → How to delete your account | The hosted deletion page opens |
| Settings → top card → Sign in → Sign in with Google | Sign-in completes and you are back on Settings |
| Look at Settings and the dashboard | Settings shows your name and email. The dashboard top bar shows your Google photo (initials if it fails to load) and first name |
| Kill and reopen the app | Still signed in |
| Settings → Sign out (bottom) → confirm Sign out | Settings shows "Not signed in", the dashboard says "Guest", expenses are still there |
| Settings → Delete account (red, bottom) → Delete account, recently signed in | "Account deleted" alert. Settings shows "Not signed in". Expenses are still there. Tuckaway is gone from myaccount.google.com/connections |
| Delete account after being signed in a long time | Asks you to choose your Google account again |
| Cancel that Google picker | Account is intact |
| Choose a different Google account at that prompt | Error shown. Nothing is deleted |
| Sign in in airplane mode | No-internet message |
| After deletion, open Firebase console → Authentication → Users | The user is gone |
| Settings → Send feedback | Mail app opens, addressed to the support email, subject "Tuckaway feedback", body ends with the app version |
| Settings → Notifications → Capture from notifications | A consent dialog titled "Turn on Capture?" appears first. "No thanks", back or tap outside leave it off; "I agree" turns it on |
| Dashboard "Set up Capture" card → Open notification access (Settings → Capture has the same button) | Android's Notification access list shows Tuckaway |
| Settings → Capture from SMS | A second, separate consent dialog titled "Also capture from SMS?", with the same choices |
| With Capture on and access granted, make a small UPI payment, then open Tuckaway | The payment is in the to-review list. Its note is the notification text |
| Remove that item (✕, then Remove) | It leaves the to-review list |
| Settings → Capture → Open battery settings (shown only when Tuckaway is not exempt; the dashboard card's button has the same name) | Android's battery-optimisation list opens. No one-tap exemption dialog |
| Settings → Capture → Supported apps | The list includes "Amazon (for Amazon Pay)" |
| Settings → Capture → Share diagnostics | The share sheet opens. The report has no notification text |
| Turn Capture from notifications off | The switch goes off at once, the SMS switch and the Capture row disappear, and captured-but-unchecked notifications are discarded |
| Install the closed-test build from Play, then sign in | Works (this uses the Play app signing fingerprints) |

## Play Console forms

1. App content → Privacy policy: enter `https://quietshelf-a100c.firebaseapp.com/privacy-policy`.
2. App content → Data safety. Suggested answers, checked against the code. Rows still marked **unverified** are judgement calls.

| Question | Answer | Why |
|---|---|---|
| Does the app collect or share any of the required user data types? | Yes | Only when the user signs in: Firebase Authentication receives account data. Data sent to a service provider counts as collected |
| Is all user data encrypted in transit? | Yes | Firebase uses HTTPS |
| Do you provide a way for users to request that their data is deleted? | Yes | In the app (Settings → Delete account) and at the account deletion URL below |
| Does your app allow users to create an account? | Yes: OAuth (Sign in with Google); deletion URL below | **unverified** wording |
| Shared with third parties? | No | Firebase acts for the developer, so it is "collected", not "shared" |
| Personal info → Name | Collected. Optional (users can choose). Not processed ephemerally. Purposes: App functionality, Account management | Stored in the Firebase account. Shown in Settings and on the dashboard |
| Personal info → Email address | Collected. Optional. Purposes: App functionality, Account management | Stored in the Firebase account. Shown in Settings |
| Personal info → User IDs | Collected. Optional. Purpose: Account management | The Firebase account ID |
| Personal info → Other info (profile photo link) | Collected. Optional. Purposes: App functionality, Account management | The app receives a link to the Google photo and shows the photo on the dashboard. It never reads or uploads a photo of its own. "Photos" would also pass review; no Google page names profile pictures (**unverified**) |
| Device or other IDs | Not collected | Firebase's Play data disclosure for Authentication lists IP address and user agent, not device IDs. IP address has no data type unless it is used for location |
| Financial info, Messages, App activity (including installed apps), App info and performance, Location, Photos and videos, Contacts | Not collected | Data stays on the phone. Export, diagnostics and feedback email are handed by the user to another app; the app itself transmits nothing ("Collect" means transmitting data from your app off the device). Whether a `mailto:` email counts is not addressed (**unverified**) |

These answers assume `lib/firebase.ts` starts only the Firebase app and sign-in (checked on 2026-12-26: it does) and that the dev client is left out of the build (see step 6 of "First release on Play"). If Analytics, App Check or Performance is ever added, or the dev client ships, add App info and performance, and Device or other IDs.

3. Account deletion URL: `https://quietshelf-a100c.firebaseapp.com/delete-account`. Assume this applies to closed tests too (**unverified**).
4. App access: choose that all functionality is available without special access. Add a note that Google sign-in is optional, and that Capture needs Android notification access and Indian rupee payment notifications.
5. Closed test: a personal account created after 13 Nov 2023 needs at least 12 testers opted in for 14 consecutive days before you can apply for production access.

## First release on Play

Do these in order. Steps 1 to 6 must be done before the closed test can roll out. Steps 7 to 9 come right after the first upload, before testers rely on the app.

### 1. Developer account

- Finish identity verification. Then finish device verification in the Play Console mobile app, on a physical Android phone (Android 10 or later). New personal accounts need both.
- Set the public developer name to exactly "Quiet Shelf". The privacy policy and the deletion page use that name, and Play wants the deletion page to name the developer as the listing does.
- For a personal account, Google may also show your legal name, country and email address on the listing (**unverified**: Google's pages disagree). Check the account's public details before you publish.

### 2. Create the app

Play Console → Home → Create app.

- App name: Tuckaway.
- Default language: English. The listing text in [store-listing.md](store-listing.md) is plain English.
- App or game: App. Free or paid: Free. A free app can't be changed to paid later (**unverified**).
- Accept the declarations and create the app.

### 3. App content forms

Find these under Policy and programs → App content (or search "App content"; **unverified**), or in the dashboard's "Set up your app" list.

| Form | Answer | Why |
|---|---|---|
| Privacy policy | `https://quietshelf-a100c.firebaseapp.com/privacy-policy` | The hosted page built from `docs/privacy-policy.md` |
| App access | All functionality is available without special access. Note: "Google sign-in is optional; every feature works without it. Capture is optional: it needs Android notification access and reads Indian rupee payment notifications from the apps on its list." | A reviewer can use everything without an account |
| Ads | No, the app does not contain ads | There is no ad library in the app |
| Content rating | Fill in the questionnaire. Choose the utility / productivity / other kind of app (the wording varies, **unverified**). Answer No to violence, sexual content, bad language, drugs, gambling, user interaction or user-generated content, sharing location, and digital purchases | It is an expense tracker with none of these |
| Target audience and content | 18 and over only. The app does not appeal to children | It is a money app for adults, and the privacy policy says it is not meant for children. Choosing younger age groups would bring in the Families policy |
| News app | No | It publishes no news |
| COVID-19 contact tracing and status (only if Play still shows it) | Not a contact-tracing or status app | |
| Data safety | The answers in "Play Console forms" above | They match the privacy policy |
| Government app | No | Not made by or for a government |
| Financial features | "Other", described as: "Personal expense tracker. Records expenses the user enters or that it finds in the user's own payment notifications, on the phone. No payments, transfers, loans, credit, investing or advice." The other possible answer is "My app doesn't provide any financial features" (**unverified** which one reviewers expect) | The declaration applies to closed tests too, and it has no "budgeting" option |
| Health apps | The app has no health features (**unverified** whether Play asks every app) | |
| Advertising ID | No, the app does not use an advertising ID | No library manifest checked adds the `AD_ID` permission. Confirm after upload (step 9) |

Notification access needs no permission declaration form: it is not on Play's list of permissions that need one. Play's user data rules still require the consent dialog shown before capture starts; the app has it.

### 4. Store listing

- Grow users → Store presence → Store listings. Paste the text and upload the graphics from [store-listing.md](store-listing.md).
- Store settings: category Finance; add tags; contact email `sibi.sibichandru@gmail.com` (required, shown publicly); website `https://quietshelf-a100c.firebaseapp.com`. Leave the phone number empty unless you want it public.

### 5. Closed testing track and testers

Testing → Closed testing. Use the track Play created, or create one.

- Countries / regions: India. Capture only understands ₹, Rs and INR.
- Testers: create an email list with your testers' Google account addresses, or use a Google Group. You need at least 12; invite 15 or more, because anyone who drops out stops counting.
- Pricing is Free from step 2.

### 6. Build and upload the bundle

- The dev client is left out of every EAS build except the `development` profile: `scripts/eas-pre-install.js` runs before the install step and excludes `expo-dev-client`, `expo-dev-launcher` and `expo-dev-menu` from the native build. ML Kit, which the dev client brings in, sends device information and per-installation identifiers to Google "for diagnostics and usage analytics", which would contradict the privacy policy and the Data safety answers. Look for the line "Left out of this build" in the build log's pre-install step; after upload, confirm in App bundle explorer that no `com.google.mlkit` library is listed (**unverified** until the first build).
- Build: `eas build -p android --profile production` (you run this; agents don't). It makes an AAB. EAS raises the version code by itself.
- The version name is `1.0.0`, reset for the new listing (set in `app.json`). EAS keeps counting the version code on its own.
- Closed testing → Create new release. Play App Signing is automatic for new apps (hybrid signing, Google-generated keys); there is nothing to accept.
- Upload the AAB in Play Console. `eas submit` also works but needs a Google service-account key and sends the first release to the internal testing track unless you set the track. Paste the release notes from [store-listing.md](store-listing.md).
- Save, review the warnings, and start the rollout to closed testing. If Play shows "Send changes for review" on the Publishing overview page, press it. A new app's first review can take several days (**unverified**).

### 7. Add Play's signing key to Firebase

Open the Play app signing page (type "Play app signing" in Play Console's search box). New apps use hybrid signing with Google-generated keys, which lists fingerprints for three keys under App signing key. Copy the SHA-1 and SHA-256 of every key listed and add each in Firebase (steps 4 and 5 of "What you need to do in Firebase"). No rebuild is needed. Without them, testers see "Google sign-in isn't set up for this build yet" (DEVELOPER_ERROR, code 10).

### 8. Testers opt in

- Closed testing → Testers. Copy the join link and send it to your testers.
- Each tester opens it while signed in with the Google account on your list, accepts the invitation, then installs Tuckaway from the Play Store link on that page. It can take a few hours before the app shows up for them.
- New personal accounts (created after 13 Nov 2023) need at least 12 testers who have stayed opted in for at least 14 days in a row before applying for production. Ask testers to keep the app installed, use it, and send feedback through Settings → Send feedback.

### 9. Pre-launch report and bundle checks

- The pre-launch report runs by itself after you upload a test build. Open it from Testing → Pre-launch report (or Quality → Pre-launch report). Read the crashes, ANRs, accessibility and security warnings. Its robot does not sign in; that is fine because sign-in is optional.
- App bundle explorer: check that 16 KB memory page size is supported. Check the permission list has no `AD_ID`, no SMS permission, no exact alarm and no `QUERY_ALL_PACKAGES`.
- Check the Inbox and Policy status pages for any policy messages.
- Run the device checklist in "Build and test" with the build installed from Play.

### 10. Before you apply for production

- At least 12 testers opted in for 14 days in a row.
- No crashes in the pre-launch report, and the device checklist passes.
- The "Before production" list below is done or decided.
- The privacy policy and Data safety answers still match the app. Redeploy the pages after any edit.
- Then go to Dashboard → Apply for production. Google asks three sets of questions: about your closed test, about your app, and about your production readiness. Answer plainly: how many testers, what they reported, and what you changed.

## Before production (not needed for the closed test)

- **Google sign-in button.** Use Google's current button artwork (current "G" logo and Google's font), because Google's branding rules forbid an outdated "G" and review can reject it.
- **Phone-to-phone copying.** The privacy policy now says some phones copy app data to a new phone during setup; block it with `dataExtractionRules` only if you would rather it never happens.
- **Decide whether sign-in ships.** Sign-in has no feature behind it yet (no sync, no backup), and Play asks apps to collect only what they need; turning it off removes the Data safety rows and the account-deletion duty.
- **SMS capture.** Keep it off by default and described plainly, because Play could read SMS-app notification capture as a way around its SMS policy; remove the switch if review objects.
- **Old Google Sign-In library.** If sign-in fails on the closed-test build, move to Credential Manager, because Google has announced the old sign-in API will be removed.
- **Internal names.** Optionally change the `nook` link scheme to `tuckaway`, because it still carries the old name (the EAS `slug` must stay).

## Before you publish

- [ ] Redeploy the hosted pages (`npx firebase-tools deploy --only hosting`) after any edit to the privacy policy or deletion page. The in-app links point at the hosted pages.
- [x] `lib/firebase.ts` only calls `initializeApp` and `initializeAuth` or `getAuth`, with no Analytics, App Check, Performance, Firestore or Remote Config (checked 2026-12-26). The privacy policy and Data safety answers assume this; check again if that file changes.
- [ ] Confirm the free plan's 3,000 daily active user cap is acceptable (**unverified**).
- [ ] Add every Play app signing fingerprint (all keys listed) to Firebase.
