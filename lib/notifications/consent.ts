/**
 * Consent prompts for auto-capture. Each promise in this copy is backed by
 * code: the native listener reads only what `effectivePackages` allows,
 * the drain keeps text only as the note on a detected expense, and reject
 * records and diagnostics carry no text. Change the copy and the code
 * together.
 */

import { Alert } from 'react-native';

/** Resolves true only on "I agree"; "No thanks", back or tapping outside is false. */
function ask(title: string, message: string): Promise<boolean> {
  return new Promise((resolve) => {
    Alert.alert(
      title,
      message,
      [
        { text: 'No thanks', style: 'cancel', onPress: () => resolve(false) },
        { text: 'I agree', onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}

export function confirmCaptureConsent(): Promise<boolean> {
  return ask(
    'Turn on auto-capture?',
    'Tuckaway will read the text of notifications posted by your payment and banking apps to detect transactions (amount, merchant, date and time).\n\n' +
      '• Reading happens only on this phone. Nothing is uploaded or shared.\n' +
      '• The notification text is saved as the note on each detected expense, and is included if you export to CSV.\n' +
      '• Notifications from other apps are not read. Tuckaway only notes which app posted one, so you can add that app to the list.\n\n' +
      'You can turn this off any time in Settings.',
  );
}

export function confirmSmsConsent(): Promise<boolean> {
  return ask(
    'Also capture from SMS?',
    'Many banks send alerts by SMS. If you turn this on, Tuckaway will read each SMS notification shown by your messaging app to check whether it is a transaction.\n\n' +
      '• Checked only on this phone. Nothing is uploaded or shared.\n' +
      '• Messages that are not transactions are discarded after checking; their text is not kept.\n' +
      '• The text of transaction messages is saved as the note on the detected expense.\n\n' +
      'You can turn this off any time in Settings.',
  );
}
