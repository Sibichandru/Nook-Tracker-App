import { BottomSheetModalProvider } from '@gorhom/bottom-sheet';
import { Stack } from 'expo-router';

export default function AppLayout() {
  return (
    <BottomSheetModalProvider>
      {/* Screens under the top one stop re-rendering until they're shown again. */}
      <Stack screenOptions={{ headerShown: false, freezeOnBlur: true }} />
    </BottomSheetModalProvider>
  );
}
