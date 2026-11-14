import {
  BeVietnamPro_500Medium,
  BeVietnamPro_600SemiBold,
  BeVietnamPro_800ExtraBold,
  useFonts,
} from '@expo-google-fonts/be-vietnam-pro';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import { Colors } from '@/constants/theme';
import { configureNotifications } from '@/lib/notifications';
import { SessionProvider, useSession } from '@/lib/session';

SplashScreen.preventAutoHideAsync();
configureNotifications();

export default function RootLayout() {
  const [loaded, error] = useFonts({ BeVietnamPro_500Medium, BeVietnamPro_600SemiBold, BeVietnamPro_800ExtraBold });
  const ready = loaded || !!error;

  useEffect(() => {
    if (ready) SplashScreen.hideAsync();
  }, [ready]);

  if (!ready) return null;

  return (
    <SessionProvider>
      <StatusBar style="dark" />
      <RootStack />
    </SessionProvider>
  );
}

/**
 * Màn hình nào mở được tuỳ theo máy này đang là ai: chưa vào gia đình thì chỉ có màn hình bắt đầu,
 * bố mẹ chỉ vào được `/parent`, con chỉ vào được `/child`. Vai đổi (rời gia đình, bị gỡ khỏi gia đình)
 * thì tự quay về `index`.
 */
function RootStack() {
  const { status, member } = useSession();
  const role = status === 'signedIn' ? (member?.role ?? null) : null;

  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: Colors.bg }, animation: 'fade' }}>
      <Stack.Screen name="index" />
      <Stack.Protected guard={status === 'signedOut'}>
        <Stack.Screen name="welcome" />
        <Stack.Screen name="create-family" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="join" options={{ animation: 'slide_from_right' }} />
      </Stack.Protected>
      <Stack.Protected guard={role === 'parent'}>
        <Stack.Screen name="parent" />
      </Stack.Protected>
      <Stack.Protected guard={role === 'child'}>
        <Stack.Screen name="child" />
      </Stack.Protected>
      <Stack.Screen name="privacy" options={{ animation: 'slide_from_bottom' }} />
    </Stack>
  );
}
