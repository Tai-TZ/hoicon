import { Stack, useRouter } from 'expo-router';
import { useEffect } from 'react';

import { Colors, Fonts, FontSize } from '@/constants/theme';
import { useNotificationReceived, useNotificationTaps, usePushRegistration } from '@/hooks/use-notifications';
import { syncCheckins } from '@/lib/checkins';
import { loadSentReplies } from '@/lib/sent-replies';
import { useSession } from '@/lib/session';

/** Máy con: năm thẻ chính, và các màn hình chi tiết mở chồng lên (có nút quay lại của hệ thống). */
export default function ChildLayout() {
  const router = useRouter();
  const { refresh } = useSession();

  useEffect(() => {
    loadSentReplies();
  }, []);

  usePushRegistration();

  // Bấm vào thông báo (kể cả khi app đang tắt): cảnh báo thì mở thẳng cảnh báo đó;
  // "có máy mới vào gia đình" thì mở thẻ Gia đình để gỡ ngay nếu không phải người nhà;
  // hỏi thăm (không khoẻ, chưa trả lời) mở thẻ Cảnh báo có tình trạng sáng nay; bản tin mở "Hôm nay";
  // huyết áp rất cao mở sổ huyết áp của người đó;
  // thông tin cũ cần xem lại mở thẻ Gia đình; bố mẹ báo một câu trả lời sai thì mở đúng câu đó.
  useNotificationTaps((data) => {
    if (data.type === 'alert' || data.type === 'escalation' || data.type === 'content_report' || data.type === 'claim') {
      router.push({ pathname: '/child/event/[id]', params: { id: data.event_id } });
    } else if (data.type === 'device') {
      router.push('/child/family');
    } else if (data.type === 'checkin') {
      router.navigate('/child');
      syncCheckins().catch(() => undefined);
    } else if (data.type === 'blood_pressure') {
      router.push({ pathname: '/child/pressure/[memberId]', params: { memberId: data.member_id } });
    } else if (data.type === 'dose') {
      router.navigate('/child/medicine');
    } else if (data.type === 'review') {
      router.navigate('/child/family');
    } else if (data.type === 'voice_answer') {
      refresh().catch(() => undefined);
      router.push('/child/settings');
    } else if (data.type === 'digest') {
      router.push({ pathname: '/child/digest', params: { day: data.day } });
    }
  });

  // Đang mở app mà bố mẹ vừa trả lời hỏi thăm (hoặc quá giờ chưa trả lời): cập nhật tình trạng ngay.
  useNotificationReceived((data) => {
    if (data.type === 'checkin') syncCheckins().catch(() => undefined);
    // Bố mẹ vừa trả lời đề xuất giọng: bỏ dòng "Đang chờ" và hiện giọng đang dùng.
    if (data.type === 'voice_answer') refresh().catch(() => undefined);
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
        // Chữ không hiện, nhưng trình đọc màn hình đọc nó; để trống thì đọc thành tên thư mục "(tabs)".
        headerBackTitle: 'Quay lại',
        contentStyle: { backgroundColor: Colors.bg },
      }}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="event/[id]" options={{ title: 'Chi tiết' }} />
      <Stack.Screen name="pair/[memberId]" options={{ title: 'Ghép máy', presentation: 'modal' }} />
      <Stack.Screen name="prescription/[id]" options={{ title: 'Đơn thuốc' }} />
      <Stack.Screen name="member/[id]" options={{ title: 'Người trong gia đình' }} />
      <Stack.Screen name="note/[id]" options={{ title: 'Lời dặn' }} />
      <Stack.Screen name="settings" options={{ title: 'Cài đặt' }} />
      <Stack.Screen name="voice" options={{ title: 'Ghi giọng của bạn' }} />
      <Stack.Screen name="digest" options={{ title: 'Hôm nay' }} />
      <Stack.Screen name="pressure/[memberId]" options={{ title: 'Huyết áp' }} />
      <Stack.Screen name="profile/[memberId]" options={{ title: 'Hồ sơ' }} />
      <Stack.Screen name="contacts" options={{ title: 'Danh bạ tin cậy' }} />
      <Stack.Screen name="contact/[id]" options={{ title: 'Người tin cậy' }} />
      <Stack.Screen name="appointments" options={{ title: 'Lịch hẹn' }} />
      <Stack.Screen name="appointment/[id]" options={{ title: 'Lịch hẹn' }} />
      <Stack.Screen name="titles" options={{ title: 'Cách xưng hô' }} />
      <Stack.Screen name="delete-family" options={{ title: 'Xoá gia đình' }} />
    </Stack>
  );
}
