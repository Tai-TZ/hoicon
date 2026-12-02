import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Card, Icon, SectionTitle, SmallButton, Txt } from '@/components/ui';
import { Colors, FontSize, Spacing } from '@/constants/theme';
import type { IconName } from '@/constants/icons';
import { useNow } from '@/hooks/use-now';
import { useTitles } from '@/hooks/use-titles';
import { confirmInfo, errorMessage, listStaleInfo } from '@/lib/api';
import type { StaleItem, StaleKind } from '@/types/api';

const KIND: Record<StaleKind, { label: string; icon: IconName }> = {
  note: { label: 'Lời dặn', icon: 'note' },
  contact: { label: 'Danh bạ', icon: 'contacts' },
  profile: { label: 'Hồ sơ', icon: 'medical' },
  prescription: { label: 'Đơn thuốc', icon: 'pill' },
};

const DAY_MS = 24 * 60 * 60 * 1000;

function age(iso: string, now: number): string {
  const months = Math.floor((now - new Date(iso).getTime()) / (30 * DAY_MS));
  return months >= 12 ? `${Math.floor(months / 12)} năm chưa xem lại` : `${months} tháng chưa xem lại`;
}

/**
 * "Còn đúng không?": thông tin quá 6 tháng chưa sửa hay xem lại. Số bác sĩ đổi, thuốc đổi; Hỏi Con đọc
 * thông tin sai cho bố mẹ còn nguy hiểm hơn là không có. Không có gì cũ thì không hiện gì.
 */
export function StaleInfo() {
  const router = useRouter();
  const t = useTitles();
  const [items, setItems] = useState<StaleItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const now = useNow();

  // Quay lại từ màn hình sửa: tải lại, thông tin vừa sửa không còn trong danh sách.
  useFocusEffect(
    useCallback(() => {
      listStaleInfo()
        .then(setItems)
        .catch(() => undefined);
    }, []),
  );

  const open = (item: StaleItem) => {
    if (item.kind === 'note') router.push({ pathname: '/child/note/[id]', params: { id: item.id } });
    else if (item.kind === 'contact') router.push({ pathname: '/child/contact/[id]', params: { id: item.id } });
    else if (item.kind === 'profile') router.push({ pathname: '/child/profile/[memberId]', params: { memberId: item.id } });
    else router.push({ pathname: '/child/prescription/[id]', params: { id: item.id } });
  };

  const stillRight = (item: StaleItem) => {
    setError(null);
    setItems((current) => current.filter((i) => i !== item));
    confirmInfo(item.kind, item.id).catch((e: unknown) => {
      setItems((current) => [item, ...current]);
      setError(errorMessage(e, 'Chưa ghi được, thử lại nhé.'));
    });
  };

  if (items.length === 0) return null;
  return (
    <>
      <SectionTitle>Còn đúng không?</SectionTitle>
      <Card color={Colors.warnSoft}>
        <Txt size={FontSize.small} color={Colors.warnText}>
          Mấy thông tin này đã lâu chưa xem lại. Số điện thoại, thuốc có thể đã đổi. Bạn xem còn đúng không để Hỏi Con không
          đọc sai cho {t.parent}.
        </Txt>
        {items.map((item) => (
          <View key={`${item.kind}-${item.id}`} style={styles.item}>
            <View style={styles.row}>
              <Icon name={KIND[item.kind].icon} size={18} color={Colors.warnText} />
              <View style={styles.flex}>
                <Txt weight="bold" numberOfLines={2}>
                  {item.title}
                </Txt>
                <Txt size={FontSize.small} color={Colors.textMuted}>
                  {KIND[item.kind].label} · {age(item.last_checked_at, now)}
                </Txt>
              </View>
            </View>
            <View style={styles.actions}>
              <SmallButton label="Vẫn đúng" icon="check" tone="primary" onPress={() => stillRight(item)} />
              <SmallButton label="Mở để sửa" icon="edit" onPress={() => open(item)} />
            </View>
          </View>
        ))}
        {!!error && (
          <Txt size={FontSize.small} color={Colors.dangerText}>
            {error}
          </Txt>
        )}
      </Card>
    </>
  );
}

const styles = StyleSheet.create({
  item: { gap: Spacing.two, paddingTop: Spacing.two, borderTopWidth: 1, borderTopColor: Colors.line },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  flex: { flex: 1 },
});
