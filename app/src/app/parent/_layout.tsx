import { Stack, useRouter } from 'expo-router';
import { useEffect } from 'react';
import { AppState, StyleSheet, View } from 'react-native';

import { ChildReplyOverlay } from '@/components/child-reply-overlay';
import { Colors } from '@/constants/theme';
import { useNotificationReceived, useNotificationTaps, usePushRegistration } from '@/hooks/use-notifications';
import { useTitles } from '@/hooks/use-titles';
import { loadCachedMedications, syncMedications } from '@/lib/medications';
import { checkRepliesNow } from '@/lib/reply-feed';
import { prepareAudio } from '@/lib/speak';

/** Máy bố mẹ: thẻ "con vừa trả lời" nổi trên mọi màn hình, lời nhắc thuốc đặt lại mỗi lần mở app. */
export default function ParentLayout() {
  const router = useRouter();
  const { parent } = useTitles();

  useEffect(() => {
    prepareAudio();
    loadCachedMedications();
  }, []);

  usePushRegistration();

  // Lịch thuốc có thể vừa được con sửa: tải lại và đặt lại lời nhắc khi mở app.
  useEffect(() => {
    const sync = () => {
      syncMedications({ parent }).catch(() => undefined);
    };
    sync();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') sync();
    });
    return () => subscription.remove();
  }, [parent]);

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
    }
  });

  return (
    <View style={styles.root}>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: Colors.bg } }} />
      <ChildReplyOverlay />
    </View>
  );
}

const styles = StyleSheet.create({ root: { flex: 1, backgroundColor: Colors.bg } });
