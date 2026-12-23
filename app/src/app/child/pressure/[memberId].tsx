import { Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, Share, StyleSheet, View } from 'react-native';

import { EmptyState } from '@/components/art/empty-state';
import { Page } from '@/components/child/page';
import { PressureChart } from '@/components/child/pressure-chart';
import { LoadingDots } from '@/components/loading';
import { Card, Chip, Icon, SectionTitle, SmallButton, Txt } from '@/components/ui';
import { Colors, FontSize, Spacing, Touch } from '@/constants/theme';
import { useTitles } from '@/hooks/use-titles';
import { deleteBloodPressure, errorMessage, listBloodPressures } from '@/lib/api';
import { BLOOD_PRESSURE_DAYS, LEVEL_LABEL } from '@/lib/blood-pressure';
import { confirm } from '@/lib/confirm';
import { clock, fullDate, when } from '@/lib/format';
import type { BloodPressureEntry, BloodPressureLevel } from '@/types/api';

const LEVEL_COLOR: Record<BloodPressureLevel, string> = {
  very_high: Colors.dangerText,
  high: Colors.warnText,
  normal: Colors.safeText,
  low: Colors.warnText,
};

const numbers = ({ reading }: BloodPressureEntry) => `${reading.systolic}/${reading.diastolic}`;

/** Sổ huyết áp của bố mẹ trên máy con: biểu đồ, từng lần đo, và gửi cả sổ cho bác sĩ. */
export default function PressureScreen() {
  const { memberId } = useLocalSearchParams<{ memberId: string }>();
  const t = useTitles();
  const name = t.parents.length > 1 ? (t.parents.find((p) => p.id === memberId)?.display_name ?? t.parent) : t.parent;
  // Không giữ bản sao trên máy con: đây là số sức khoẻ của người khác.
  const [entries, setEntries] = useState<BloodPressureEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(
    () =>
      listBloodPressures(BLOOD_PRESSURE_DAYS)
        .then((all) => {
          setEntries(all.filter((e) => e.member_id === memberId));
          setError(null);
        })
        .catch((e: unknown) => setError(errorMessage(e, 'Chưa tải được sổ huyết áp.'))),
    [memberId],
  );

  useEffect(() => {
    load();
  }, [load]);

  const share = () => {
    const lines = (entries ?? []).map(
      // Ghi đủ ngày: bác sĩ có thể mở vào hôm khác, "hôm nay" sẽ thành sai.
      (e) => `${fullDate(e.measured_at)} ${clock(e.measured_at)}: ${numbers(e)}${e.reading.pulse !== null ? `, nhịp tim ${e.reading.pulse}` : ''}${e.reading.symptoms ? ', có dấu hiệu nguy hiểm' : ''}`,
    );
    Share.share({ message: [`Huyết áp đo ở nhà của ${name}, ${BLOOD_PRESSURE_DAYS} ngày qua`, ...lines].join('\n') }).catch(() => undefined);
  };

  const remove = async (entry: BloodPressureEntry) => {
    const ok = await confirm({
      title: 'Xoá lần đo này?',
      message: `${numbers(entry)}, ${when(entry.measured_at)}. Xoá rồi không lấy lại được.`,
      confirmLabel: 'Xoá',
      destructive: true,
    });
    if (!ok) return;
    deleteBloodPressure(entry.id)
      .then(() => setEntries((prev) => (prev ?? []).filter((e) => e.id !== entry.id)))
      .catch((e: unknown) => setError(errorMessage(e, 'Chưa xoá được.')));
  };

  return (
    <Page
      refreshing={refreshing}
      onRefresh={() => {
        setRefreshing(true);
        load().finally(() => setRefreshing(false));
      }}>
      <Stack.Screen options={{ title: `Huyết áp của ${name}` }} />
      {!!error && <Txt color={Colors.dangerText}>{error}</Txt>}
      {entries === null && !error && <LoadingDots />}
      {entries?.length === 0 && (
        <EmptyState
          figure="parent"
          title="Chưa có lần đo nào"
          body={`Trên máy của ${t.parent}, bấm Huyết áp ở màn hình chính rồi nhập số vừa đo. Số sẽ hiện ở đây.`}
        />
      )}
      {!!entries?.length && (
        <>
          <Card>
            <PressureChart entries={entries} />
          </Card>
          <SmallButton label="Gửi sổ cho bác sĩ" icon="share" tone="soft" onPress={share} />
          <SectionTitle>{`${entries.length} lần đo trong ${BLOOD_PRESSURE_DAYS} ngày`}</SectionTitle>
          <Card style={styles.list}>
            {entries.map((entry, index) => (
              <View key={entry.id} style={[styles.row, index > 0 && styles.divider]}>
                <View style={styles.flex}>
                  <Txt size={FontSize.sub} weight="bold">
                    {numbers(entry)}
                    {entry.reading.pulse !== null && (
                      <Txt size={FontSize.small} color={Colors.textMuted}>
                        {`  nhịp tim ${entry.reading.pulse}`}
                      </Txt>
                    )}
                  </Txt>
                  <Txt size={FontSize.small} color={Colors.textMuted}>
                    {when(entry.measured_at)}
                  </Txt>
                  {entry.reading.symptoms && (
                    <Txt size={FontSize.small} weight="semibold" color={Colors.dangerText}>
                      {t.Parent} báo có dấu hiệu nguy hiểm
                    </Txt>
                  )}
                </View>
                <View>
                  <Chip
                    label={LEVEL_LABEL[entry.level]}
                    icon={entry.level === 'very_high' ? 'warning' : undefined}
                    color={LEVEL_COLOR[entry.level]}
                  />
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Xoá lần đo ${numbers(entry)}`}
                  onPress={() => void remove(entry)}
                  style={styles.delete}>
                  <Icon name="trash" size={18} color={Colors.textMuted} />
                </Pressable>
              </View>
            ))}
          </Card>
          <Txt size={FontSize.small} color={Colors.textMuted}>
            Sổ này chỉ ghi lại số đo, không thay lời khám. Đừng tự đổi thuốc theo các số này.
          </Txt>
        </>
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  list: { paddingVertical: Spacing.two, gap: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, paddingVertical: Spacing.two },
  divider: { borderTopWidth: 1, borderColor: Colors.line },
  flex: { flex: 1 },
  delete: { width: Touch.min, height: Touch.min, alignItems: 'center', justifyContent: 'center' },
});
