# Play Console and Firebase checklist: Google sign-in

For the developer. Not for end users. Items marked **unverified** could not be confirmed from documentation.

## What you need to do in Firebase

1. Open the Quiet Shelf Firebase project (`quietshelf-a100c`). The Web client ID in `lib/auth.ts` and the web app config in `lib/firebase.ts` must both come from this project. Go to Project settings → Your apps → Add app → Android.
2. Enter package name `com.quietshelf.tuckaway`. Register the app. Skip the `google-services.json`, Gradle plugin and Firebase BoM steps the console shows next; this app does not use them.
3. Add the SHA-1 and SHA-256 fingerprints of the EAS upload keystore. Run `eas credentials -p android`, choose the build profile, and read the fingerprints listed (**unverified**; fallback: `keytool -list -v -keystore <file>`).
4. After you create the app in Play Console and upload the first bundle, open Play Console → App integrity → Play app signing. Copy the SHA-1 and SHA-256 of the **App signing key**. Whether this is visible before the first upload is **unverified**.
5. Come back to Firebase → Project settings → your Android app → Add fingerprint, and add the Play app signing fingerprints. If you skip this, sign-in fails for testers with `DEVELOPER_ERROR` (code 10).
6. Go to Authentication → Sign-in method → Google. Enable it and choose a support email. Save.
7. The downloaded `google-services.json` is **not needed** by the app. Do not commit it.

If you use a different Firebase project instead, change two things by hand: the Web client ID constant in `lib/auth.ts`, and the web config in `lib/firebase.ts`.

## Public pages (Firebase Hosting)

The home page, privacy policy and account-deletion page are served free from Firebase Hosting. They are built from `docs/privacy-policy.md` and `docs/delete-account.md` each time you deploy.

1. Sign in once: `npx firebase-tools login` (add `--no-localhost` if no browser opens on this machine).
2. Deploy: `npx firebase-tools deploy --only hosting`. Needs Python 3 with the `markdown` package.
3. Open `https://quietshelf-a100c.firebaseapp.com`, `/privacy-policy` and `/delete-account` and check each loads.
4. Redeploy whenever you edit either Markdown file. The app's Settings links point at these pages.

## Google Auth Platform (OAuth consent screen)

1. Open Google Cloud console for the Firebase project → Google Auth Platform.
2. Set User type to External and publishing status to In production.
3. Fill in the app name, user support email and developer contact email.
4. Under Branding, set Application home page to `https://quietshelf-a100c.firebaseapp.com` and Application privacy policy link to `https://quietshelf-a100c.firebaseapp.com/privacy-policy`. Both fields are required. Leave the terms of service link and the logo empty. `quietshelf-a100c.firebaseapp.com` is already listed under Authorized domains. Deploy the public pages first (see below) so the links work.
5. The app uses only the basic scopes (openid, email, profile). Do not add scopes under Data Access. Check Verification Center for the current status; Google's pages disagree on whether a basic-scope app in production needs any verification (**unverified**).

## Build and test

1. A preview build installed directly uses the EAS keystore fingerprint.
2. A build delivered by a Play closed test uses the Play app signing fingerprint.
3. Run this checklist on a real phone:

| Step | Expected result |
|---|---|
| First launch | Onboarding, then the sign-in screen with "Not now" |
| Tap "Not now" | Dashboard opens. The app never asks again on later launches |
| Sign in from Settings | Sign-in completes |
| Look at Settings | Your name and email appear |
| Kill and reopen the app | Still signed in |
| Sign out | Signed out. Expenses are still there |
| Delete account, recently signed in | Account deleted, signed out |
| Delete account after being signed in a long time | Asks for Google again |
| Cancel that Google picker | Account is intact |
| Choose a different Google account at that prompt | Error shown. Nothing is deleted |
| Sign in in airplane mode | No-internet message |
| After deletion, open Firebase console → Authentication → Users | The user is gone |

## Play Console forms

1. App content → Privacy policy: enter `https://quietshelf-a100c.firebaseapp.com/privacy-policy`.
2. App content → Data safety. Suggested answers. Every row marked "confirm" is an inference you must check.

| Question | Answer | Why |
|---|---|---|
| Does the app collect data? | Yes | Firebase Authentication receives account data. Data sent to a service provider counts as collected. |
| Shared? | No | Firebase acts for the developer, so it is "collected", not "shared" |
| Personal info: Name, Email address, User IDs | Collected, optional, purpose Account management (and App functionality) | Stored in the Firebase account. Confirm |
| Profile photo | Declare under Personal info or Photos, optional | The app receives only a photo URL. **Unverified** category. Confirm |
| Device or other IDs | Collected for security | Firebase processes IP address and device information. **Unverified** category. Confirm |
| Encrypted in transit | Yes | Data is encrypted in transit |
| Users can request deletion | Yes | Enter the account deletion URL below |

3. Account deletion URL: `https://quietshelf-a100c.firebaseapp.com/delete-account`. Assume this applies to closed tests too (**unverified**).
4. App access: choose that all functionality is available without special access. Add a note that Google sign-in is optional. Confidence is medium.
5. Closed test: a personal account created after 13 Nov 2023 needs at least 12 testers opted in for 14 consecutive days before you can apply for production access.

## Before you publish

- [ ] Redeploy the hosted pages (`npx firebase-tools deploy --only hosting`) after any edit to the privacy policy or deletion page. The in-app links point at the hosted pages.
- [ ] Confirm the free plan's 3,000 daily active user cap is acceptable.
- [ ] Add the Play app signing fingerprints to Firebase.
