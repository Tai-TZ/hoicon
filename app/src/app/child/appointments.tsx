import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { EmptyState } from '@/components/art/empty-state';
import { Page } from '@/components/child/page';
import { LoadingDots } from '@/components/loading';
import { Card, Chip, Icon, SmallButton, Txt } from '@/components/ui';
import { Colors, FontSize, Spacing } from '@/constants/theme';
import { useStore } from '@/hooks/use-store';
import { useTitles } from '@/hooks/use-titles';
import { errorMessage } from '@/lib/api';
import { appointmentStore, syncAppointments } from '@/lib/family-info';
import { clock, longDate } from '@/lib/format';
import { reminderLabel } from '@/lib/reminder-options';
import { useSession } from '@/lib/session';

// Máy con xem lịch cả năm tới để quản lý.
const CHILD_WINDOW_DAYS = 366;

/** Lịch hẹn của bố mẹ (khám bệnh, lấy thuốc, giỗ chạp…): máy bố mẹ nhắc trước giờ, Hỏi Con trả lời khi được hỏi. */
export default function AppointmentsScreen() {
  const router = useRouter();
  const t = useTitles();
  const { members } = useSession();
  const appointments = useStore(appointmentStore);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      await syncAppointments(CHILD_WINDOW_DAYS);
      setError(null);
    } catch (e) {
      setError(errorMessage(e, 'Chưa tải được lịch hẹn.'));
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load().catch(() => undefined);
    }, [load]),
  );

  const open = (id: string) => router.push({ pathname: '/child/appointment/[id]', params: { id } });
  const whose = (memberId: string | null) =>
    t.parents.length > 1 ? (members.find((m) => m.id === memberId)?.display_name ?? null) : null;

  return (
    <Page
      refreshing={refreshing}
      onRefresh={() => {
        setRefreshing(true);
        load().finally(() => setRefreshing(false));
      }}>
      <Txt size={FontSize.small} color={Colors.textMuted}>
        Máy của {t.parent} tự nhắc trước giờ hẹn, kể cả khi không có mạng. Khi {t.parent} hỏi “bao giờ đi khám?”, Hỏi Con trả lời ngay.
      </Txt>
      <SmallButton label="Thêm lịch hẹn" icon="plus" tone="primary" onPress={() => open('new')} />
      {!!error && (
        <Txt size={FontSize.small} color={Colors.dangerText}>
          {error}
        </Txt>
      )}
      {appointments === null && !error && <LoadingDots />}
      {appointments?.length === 0 && (
        <EmptyState
          title="Chưa có lịch hẹn nào"
          body={`Thêm lịch tái khám, lấy thuốc, tiêm phòng… để máy ${t.parent} nhắc đúng giờ.`}
          figure="parent"
          seed={13}
        />
      )}
      {appointments?.map((appointment) => (
        <Pressable key={appointment.id} accessibilityRole="button" onPress={() => open(appointment.id)}>
          <Card>
            <View style={styles.row}>
              <View style={styles.flex}>
                <Txt size={FontSize.small} weight="bold" color={Colors.primary}>
                  {longDate(appointment.starts_at)} · {clock(appointment.starts_at)}
                </Txt>
                <Txt size={FontSize.sub} weight="bold">
                  {appointment.title}
                </Txt>
                {!!appointment.place && (
                  <Txt size={FontSize.small} color={Colors.textMuted}>
                    {appointment.place}
                  </Txt>
                )}
              </View>
              <Icon name="chevron" size={16} color={Colors.primary} />
            </View>
            <View style={styles.chips}>
              {whose(appointment.member_id) && <Chip label={whose(appointment.member_id) ?? ''} icon="person" />}
              {appointment.reminders.map((minutes) => (
                <Chip key={minutes} label={reminderLabel(minutes)} icon="bell" />
              ))}
            </View>
          </Card>
        </Pressable>
      ))}
    </Page>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  flex: { flex: 1 },
});
