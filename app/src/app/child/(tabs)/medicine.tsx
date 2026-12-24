import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { EmptyState } from '@/components/art/empty-state';
import { Page, TabHeader } from '@/components/child/page';
import { LoadingDots } from '@/components/loading';
import { Card, Chip, Icon, SmallButton, Txt } from '@/components/ui';
import { Colors, FontSize, Spacing } from '@/constants/theme';
import { useTitles } from '@/hooks/use-titles';
import { dosesToday, errorMessage, listPrescriptions } from '@/lib/api';
import { clock, shortDate } from '@/lib/format';
import { capitalize, type Titles, whichParent } from '@/lib/honorific';
import type { DoseSlot, Prescription } from '@/types/api';

/** Đơn chờ kiểm tra và đơn chưa rõ của ai: đặt lên đầu thẻ vì cần con làm. */
const needsChild = (p: Prescription) => p.status === 'pending' || !p.member_id;

/** Thẻ "Tủ thuốc": các đơn thuốc của bố mẹ. Đơn Hỏi Con đọc từ ảnh cần con kiểm tra trước khi máy nhắc. */
export default function MedicineTab() {
  const router = useRouter();
  const t = useTitles();
  const [list, setList] = useState<Prescription[] | null>(null);
  const [today, setToday] = useState<DoseSlot[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      setList(await listPrescriptions());
      setError(null);
    } catch (e) {
      setError(errorMessage(e, 'Chưa tải được tủ thuốc.'));
    }
    // Trạng thái hôm nay là phần thêm: tải lỗi thì thôi, không che tủ thuốc.
    dosesToday()
      .then((result) => setToday(result.slots))
      .catch(() => undefined);
  }, []);

  useFocusEffect(
    useCallback(() => {
      load().catch(() => undefined);
    }, [load]),
  );

  const refresh = () => {
    setRefreshing(true);
    load().finally(() => setRefreshing(false));
  };

  const openNew = () => router.push({ pathname: '/child/prescription/[id]', params: { id: 'new' } });

  const cards = (prescriptions: Prescription[] | undefined) =>
    prescriptions?.map((prescription) => (
      <PrescriptionCard
        key={prescription.id}
        prescription={prescription}
        t={t}
        onPress={() => router.push({ pathname: '/child/prescription/[id]', params: { id: prescription.id } })}
      />
    ));

  return (
    <Page
      tab
      refreshing={refreshing}
      onRefresh={refresh}
      header={<TabHeader seed={23} title="Tủ thuốc" subtitle={`Thuốc ${t.parent} đang dùng`} right={<SmallButton label="Thêm" icon="plus" onPress={openNew} />} />}>
      <Txt size={FontSize.small} color={Colors.textMuted}>
        Đơn đang dùng được nhắc đúng giờ mỗi ngày trên máy của {t.parents.length > 1 ? 'người uống đơn đó' : t.parent}. Lịch chỉ để nhắc, không thay lời dặn của bác sĩ.
      </Txt>
      {!!error && (
        <Txt size={FontSize.small} color={Colors.dangerText}>
          {error}
        </Txt>
      )}
      {cards(list?.filter(needsChild))}
      {today.length > 0 && <TodayCard slots={today} t={t} />}
      {list === null && !error && <LoadingDots />}
      {list?.length === 0 && (
        <EmptyState
          figure="parent"
          seed={23}
          title="Chưa có đơn thuốc nào"
          body={`Thêm đơn để máy của ${t.parent} nhắc uống thuốc. ${t.Parent} chụp đơn thuốc gửi Hỏi Con thì đơn cũng hiện ở đây.`}
          action={<SmallButton label="Thêm đơn thuốc" icon="plus" tone="primary" onPress={openNew} />}
        />
      )}
      {cards(list?.filter((p) => !needsChild(p)))}
    </Page>
  );
}

function doseChip(slot: DoseSlot) {
  switch (slot.status) {
    case 'taken':
      return (
        <Chip
          label={slot.recorded_at ? `Đã uống lúc ${clock(slot.recorded_at)}` : 'Đã uống'}
          icon="checkCircle"
          color={Colors.safeText}
          bg={Colors.safeSoft}
          border={Colors.safe}
        />
      );
    case 'missed':
      return <Chip label="Chưa bấm “Đã uống”" icon="warning" color={Colors.warnText} border={Colors.warn} />;
    case 'due':
      return <Chip label="Tới giờ, chưa bấm" icon="clock" />;
    default:
      return <Chip label="Chưa tới giờ" color={Colors.textMuted} />;
  }
}

/** Hôm nay bố mẹ đã bấm "Đã uống" cho những giờ nào. */
function TodayCard({ slots, t }: { slots: DoseSlot[]; t: Titles }) {
  return (
    <Card>
      <Txt size={FontSize.sub} weight="bold">
        Hôm nay
      </Txt>
      {[...new Set(slots.map((slot) => slot.member_id))].map((memberId) => (
        <View key={memberId} style={styles.person}>
          {t.parents.length > 1 && <Txt weight="semibold">{capitalize(whichParent(t, memberId))}</Txt>}
          {slots
            .filter((slot) => slot.member_id === memberId)
            .map((slot) => (
              <View key={slot.time} style={styles.doseRow}>
                <Txt size={FontSize.sub} weight="bold" style={styles.doseTime}>
                  {slot.time}
                </Txt>
                <View style={styles.doseInfo}>
                  {doseChip(slot)}
                  <Txt size={FontSize.small} color={Colors.textMuted}>
                    {slot.drugs.join(', ')}
                  </Txt>
                </View>
              </View>
            ))}
        </View>
      ))}
      <Txt size={FontSize.small} color={Colors.textMuted}>
        Hỏi Con chỉ biết {t.parent} đã bấm nút hay chưa, không biết chắc {t.parent} đã uống thật.
      </Txt>
    </Card>
  );
}

function PrescriptionCard({ prescription, t, onPress }: { prescription: Prescription; t: Titles; onPress: () => void }) {
  const unsure = prescription.items.filter((item) => item.needs_review).length;
  const pending = prescription.status === 'pending';
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${prescription.title}. Bấm để sửa`} onPress={onPress}>
      <Card color={pending || !prescription.member_id ? Colors.warnSoft : Colors.surface}>
        <View style={styles.head}>
          <Txt size={FontSize.sub} weight="bold" style={styles.flex}>
            {prescription.title}
          </Txt>
          <Icon name="chevron" size={16} color={Colors.primary} />
        </View>
        {!prescription.member_id && (
          <Txt size={FontSize.small} weight="semibold" color={Colors.warnText}>
            Bấm để chọn đơn này của ai. Chưa chọn thì máy nào cũng nhắc, và Hỏi Con không báo khi quên uống.
          </Txt>
        )}
        <View style={styles.chips}>
          {!prescription.member_id ? (
            <Chip label="Chưa rõ của ai" icon="warning" color={Colors.warnText} border={Colors.warn} />
          ) : (
            t.parents.length > 1 && <Chip label={`Của ${whichParent(t, prescription.member_id)}`} icon="person" />
          )}
          {pending ? (
            <Chip label="Chờ kiểm tra" icon="eye" color={Colors.warnText} border={Colors.warn} />
          ) : (
            <Chip label="Đang nhắc" icon="bell" color={Colors.primary} border={Colors.primary} />
          )}
          {prescription.source === 'ai' && <Chip label={`Đọc từ ảnh ${shortDate(prescription.created_at)}`} icon="photo" />}
          {unsure > 0 && <Chip label={`${unsure} thuốc cần xem lại`} icon="warning" color={Colors.warnText} />}
        </View>
        {prescription.items.map((item) => (
          <Txt key={item.id} size={FontSize.small}>
            <Txt size={FontSize.small} weight="bold">
              {[item.drug, item.dose].filter(Boolean).join(' ')}
            </Txt>
            {item.times.length ? `: ${item.times.join(', ')}` : ', chưa có giờ uống'}
          </Txt>
        ))}
      </Card>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  flex: { flex: 1 },
  doseInfo: { flex: 1, gap: Spacing.half, alignItems: 'flex-start' },
  doseRow: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.three },
  doseTime: { minWidth: 56 },
  person: { gap: Spacing.two },
});
