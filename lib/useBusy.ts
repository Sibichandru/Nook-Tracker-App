import { useCallback, useRef, useState } from 'react';
import { Alert } from 'react-native';

/**
 * Guards an async action against double taps. `run` ignores calls while one is
 * in flight (the ref catches same-frame taps that state would miss) and alerts
 * if the action rejects.
 */
export function useBusy(): [
  busy: boolean,
  run: (fn: () => Promise<void>) => Promise<void>,
] {
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);

  const run = useCallback((fn: () => Promise<void>): Promise<void> => {
    if (inFlight.current) return Promise.resolve();
    inFlight.current = true;
    setBusy(true);
    return fn()
      .catch((e) => {
        Alert.alert(
          'Something went wrong',
          e instanceof Error ? e.message : 'Unknown error',
        );
      })
      .finally(() => {
        inFlight.current = false;
        setBusy(false);
      });
  }, []);

  return [busy, run];
}
