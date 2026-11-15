import { Stack, useRouter } from 'expo-router';
import { useEffect } from 'react';
import { AppState, StyleSheet, View } from 'react-native';

import { ChildReplyOverlay } from '@/components/child-reply-overlay';
import { TextScaleProvider } from '@/components/ui';
import { Colors } from '@/constants/theme';
import { useFamilySettings } from '@/hooks/use-family-settings';
import { useMorningCheckin } from '@/hooks/use-morning-checkin';
import { useNotificationReceived, useNotificationTaps, usePushRegistration } from '@/hooks/use-notifications';
import { useTitles } from '@/hooks/use-titles';
import { loadFamilyInfo, syncContacts, syncProfile } from '@/lib/family-info';
import { medicationStore } from '@/lib/medications';
import { syncNotes } from '@/lib/notes';
import { configureCheckinReminder, refreshReminders } from '@/lib/reminders';
import { checkRepliesNow } from '@/lib/reply-feed';
import { useSession } from '@/lib/session';
import { configureSpeech, prepareAudio } from '@/lib/speak';

/**
 * Máy bố mẹ: thẻ "con vừa trả lời" nổi trên mọi màn hình; giọng đọc, tốc độ và cỡ chữ theo cài đặt
 * con chọn từ xa; lời nhắc thuốc và lời con dặn tải lại mỗi lần mở app.
 */
export default function ParentLayout() {
  const router = useRouter();
  const { parent } = useTitles();
  const settings = useFamilySettings();
  const { member } = useSession();
  const memberId = member?.id ?? null;

  useEffect(() => {
    prepareAudio();
    medicationStore.load();
    loadFamilyInfo();
  }, []);

  useEffect(() => {
    configureSpeech({ voice: settings.voice, rate: settings.speech_rate });
  }, [settings.voice, settings.speech_rate]);

  usePushRegistration();
  useMorningCheckin(settings.checkin_enabled, settings.checkin_time, memberId);

  // Con có thể vừa sửa lịch thuốc, lịch hẹn, lời dặn, danh bạ, hồ sơ, giờ hỏi thăm: tải lại (và đặt lại
  // lời nhắc) khi mở app, mỗi lần quay lại app và khi giờ hỏi thăm đổi. Mất mạng thì dùng bản đã lưu trên máy.
  const checkinReminder = settings.checkin_enabled ? settings.checkin_time : null;
  useEffect(() => {
    configureCheckinReminder(checkinReminder);
    const sync = () => {
      refreshReminders({ parent }).catch(() => undefined);
      syncNotes().catch(() => undefined);
      syncContacts().catch(() => undefined);
      if (memberId) syncProfile(memberId).catch(() => undefined);
    };
    sync();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') sync();
    });
    return () => subscription.remove();
  }, [parent, memberId, checkinReminder]);

  useNotificationReceived((data) => {
    if (data.type === 'reply') checkRepliesNow();
  });

  useNotificationTaps((data) => {
    if (data.type === 'reply') {
      // Thẻ trả lời hiện trên màn hình chính.
      router.navigate('/parent');
      checkRepliesNow();
    } else if (data.type === 'medication') {
      router.navigate('/parent/medications');
    } else if (data.type === 'appointment') {
      router.navigate('/parent/appointments');
    } else if (data.type === 'checkin_reminder') {
      router.navigate('/parent/checkin');
    }
  });

  return (
    <TextScaleProvider value={settings.text_scale}>
      <View style={styles.root}>
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: Colors.bg } }} />
        <ChildReplyOverlay />
      </View>
    </TextScaleProvider>
  );
}

const styles = StyleSheet.create({ root: { flex: 1, backgroundColor: Colors.bg } });
