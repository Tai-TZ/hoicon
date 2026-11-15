import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EmptyState } from '@/components/art/empty-state';
import { LoadingDots } from '@/components/loading';
import { ScrollWithHint } from '@/components/scroll-with-hint';
import { BigButton, Card, Txt } from '@/components/ui';
import { Colors, FontSize, Spacing, Touch } from '@/constants/theme';
import { useNow } from '@/hooks/use-now';
import { useStore } from '@/hooks/use-store';
import { useTitles } from '@/hooks/use-titles';
import { appointmentStore, syncAppointments } from '@/lib/family-info';
import { clock, dayLabel } from '@/lib/format';
import type { Titles } from '@/lib/honorific';
import { appointmentText } from '@/lib/notifications';
import { say, stopSpeaking } from '@/lib/speak';
import type { Appointment } from '@/types/api';

// Lịch hẹn vừa qua vẫn hiện thêm 2 giờ (đang khám, đang trên đường về).
const GRACE_MS = 2 * 60 * 60 * 1000;

function spokenList(list: readonly Appointment[], t: Titles, now: Date): string {
  if (!list.length) return `${t.Parent} chưa có lịch hẹn nào.`;
  return list.map((a) => `${dayLabel(a.starts_at, now)}. ${appointmentText(a, t)}`).join('. ');
}

/** "Lịch hẹn": các buổi hẹn sắp tới, ngày và giờ thật to; mở ra tự đọc, máy nhắc trước giờ hẹn. */
export default function ParentAppointmentsScreen() {
  const router = useRouter();
  const t = useTitles();
  const appointments = useStore(appointmentStore);
  const now = useNow();
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    syncAppointments()
      .then(() => setOffline(false))
      .catch(() => setOffline(true));
    return () => stopSpeaking();
  }, []);

  const upcoming = (appointments ?? []).filter((a) => Date.parse(a.starts_at) > now - GRACE_MS);

  // Đọc to một lần khi đã có lịch (từ bản lưu hoặc vừa tải).
  const spoken = useRef(false);
  useEffect(() => {
    if (spoken.current || appointments === null) return;
    spoken.current = true;
    const time = new Date();
    say(spokenList(appointments.filter((a) => Date.parse(a.starts_at) > time.getTime() - GRACE_MS), t, time));
  }, [appointments, t]);

  const back = () => {
    stopSpeaking();
    if (router.canGoBack()) router.back();
    else router.replace('/parent');
  };

  return (
    <SafeAreaView style={styles.screen}>
      <Txt size={FontSize.title} weight="bold">
        Lịch hẹn
      </Txt>
      <ScrollWithHint>
        {appointments === null && !offline && (
          <View style={styles.loading}>
            <LoadingDots />
          </View>
        )}
        {offline && (
          <Txt size={FontSize.sub} color={Colors.textMuted}>
            Chưa có mạng, đang hiện lịch đã lưu.
          </Txt>
        )}
        {appointments !== null && upcoming.length === 0 && (
          <EmptyState
            large
            figure="parent"
            title="Chưa có lịch hẹn nào"
            body={`Khi ${t.child} thêm lịch khám hay lịch hẹn, lịch sẽ hiện ở đây và máy nhắc ${t.parent} trước giờ.`}
          />
        )}
        {upcoming.map((appointment) => {
          const today = dayLabel(appointment.starts_at, new Date(now)) === 'Hôm nay';
          return (
            <Card key={appointment.id} color={today ? Colors.primarySoft : Colors.surface}>
              <Txt size={FontSize.parentLarge} weight="bold" color={Colors.primary}>
                {dayLabel(appointment.starts_at, new Date(now))}
              </Txt>
              <Txt size={FontSize.display} weight="bold">
                {clock(appointment.starts_at)}
              </Txt>
              <Txt size={FontSize.parentLarge} weight="bold">
                {appointment.title}
              </Txt>
              {!!appointment.place && <Txt size={FontSize.parentBody}>Ở {appointment.place}</Txt>}
              {!!appointment.note && (
                <Txt size={FontSize.parentBody} color={Colors.textMuted}>
                  {appointment.note}
                </Txt>
              )}
            </Card>
          );
        })}
      </ScrollWithHint>
      <View style={styles.buttons}>
        <BigButton
          label="Nghe lại"
          icon="speaker"
          tone="soft"
          height={Touch.parent}
          style={styles.flex}
          onPress={() => say(spokenList(upcoming, t, new Date(now)))}
        />
        <BigButton label="Quay lại" icon="back" tone="paper" height={Touch.parent} style={styles.flex} onPress={back} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.bg, paddingHorizontal: Spacing.four, paddingVertical: Spacing.three, gap: Spacing.three },
  loading: { alignItems: 'center', paddingVertical: Spacing.five },
  buttons: { flexDirection: 'row', gap: Spacing.three },
  flex: { flex: 1 },
});
