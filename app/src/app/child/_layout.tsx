import { Stack, useRouter } from 'expo-router';
import { useEffect } from 'react';

import { Colors, Fonts, FontSize } from '@/constants/theme';
import { useNotificationTaps, usePushRegistration } from '@/hooks/use-notifications';
import { loadSentReplies } from '@/lib/sent-replies';

/** Máy con: bốn thẻ chính, và các màn hình chi tiết mở chồng lên (có nút quay lại của hệ thống). */
export default function ChildLayout() {
  const router = useRouter();

  useEffect(() => {
    loadSentReplies();
  }, []);

  usePushRegistration();

  // Bấm vào thông báo (kể cả khi app đang tắt): cảnh báo thì mở thẳng cảnh báo đó;
  // "có máy mới vào gia đình" thì mở thẻ Gia đình để gỡ ngay nếu không phải người nhà.
  useNotificationTaps((data) => {
    if (data.type === 'alert' || data.type === 'escalation') {
      router.push({ pathname: '/child/event/[id]', params: { id: data.event_id } });
    } else if (data.type === 'device') {
      router.push('/child/family');
    }
  });

  return (
    <Stack
      screenOptions={{
        headerShown: true,
        headerStyle: { backgroundColor: Colors.bg },
        headerShadowVisible: false,
        headerTintColor: Colors.primary,
        headerTitleStyle: { fontFamily: Fonts.bold, fontSize: FontSize.sub, color: Colors.text },
        headerBackButtonDisplayMode: 'minimal',
        contentStyle: { backgroundColor: Colors.bg },
      }}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="event/[id]" options={{ title: 'Chi tiết' }} />
      <Stack.Screen name="pair/[memberId]" options={{ title: 'Ghép máy', presentation: 'modal' }} />
      <Stack.Screen name="prescription/[id]" options={{ title: 'Đơn thuốc' }} />
      <Stack.Screen name="member/[id]" options={{ title: 'Người trong gia đình' }} />
      <Stack.Screen name="titles" options={{ title: 'Cách xưng hô' }} />
      <Stack.Screen name="delete-family" options={{ title: 'Xoá gia đình' }} />
    </Stack>
  );
}
