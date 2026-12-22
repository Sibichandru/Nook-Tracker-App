/**
 * Consent prompts for Capture. Each promise in this copy is backed by code:
 * the native listener reads only what `effectivePackages` allows (title, then
 * expanded or plain text) and drops text with no rupee amount before writing
 * the queue file; the drain keeps text only as the note on a captured
 * transaction; removing one wipes its note and merchant (`rejectExpense`);
 * deleting one deletes the row; turning capture off deletes the queue; reject
 * records and diagnostics carry no text; a CSV export's copy stays in the
 * app's cache until the next export or report, or the next app start
 * (`clearSharedFiles`). The app list is `allowlist.ts`: if it gains a kind of
 * app the copy doesn't name, update the copy. Change the copy and the code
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
    'Turn on Capture?',
    'Capture finds payments in your notifications and holds them for you to review. To do this, Tuckaway reads the title and text (including the expanded text) of notifications from the payment, banking and card apps on its list, the Amazon shopping app (for Amazon Pay), and any app you add. The list is in Settings → Capture.\n\n' +
      '• Everything happens on this phone. Nothing leaves it unless you share a CSV export or a diagnostics report, or copy this phone to a new one.\n' +
      '• Notifications with no rupee amount are dropped straight away and never stored. The rest wait in a file on this phone until you next open Tuckaway. Anything that is not a payment is then discarded.\n' +
      '• Each payment found keeps the notification text as its note. Notes are included in a CSV export you make; a temporary copy of the file stays in Tuckaway\'s private storage until your next export or the next time Tuckaway starts. If you remove an item from your to-review list, its text and merchant name are deleted; its amount, date and time stay on this phone so the same payment is not picked up again. Deleting a confirmed transaction deletes it, but not from CSV files you already exported.\n' +
      '• Notifications from other apps are not read. Tuckaway only notes which app posted one, so you can add that app to the list.\n\n' +
      'You can turn Capture off any time in Settings. That deletes the notifications still waiting in the file; transactions already found stay until you remove or delete them.',
  );
}

export function confirmSmsConsent(): Promise<boolean> {
  return ask(
    'Also capture from SMS?',
    'Many banks send alerts by SMS. If you turn this on, Tuckaway also reads the title and text of notifications from the messaging apps on its list: Google Messages, Samsung Messages, OnePlus Messages, Truecaller, Microsoft SMS Organizer and your phone\'s built-in Messages app. That includes your text message notifications and anything else these apps post, such as missed-call alerts.\n\n' +
      '• Everything happens on this phone. Nothing leaves it unless you share a CSV export or a diagnostics report, or copy this phone to a new one.\n' +
      '• Messages with no rupee amount are dropped straight away and never stored. The rest wait in a file on this phone until you next open Tuckaway. Anything that is not a payment is then discarded.\n' +
      '• Each payment found keeps the message text as its note. Notes are included in a CSV export you make; a temporary copy of the file stays in Tuckaway\'s private storage until your next export or the next time Tuckaway starts. If you remove an item from your to-review list, its text and merchant name are deleted; its amount, date and time stay on this phone so the same payment is not picked up again. Deleting a confirmed transaction deletes it, but not from CSV files you already exported.\n\n' +
      'You can turn this off any time in Settings.',
  );
}
