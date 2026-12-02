import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { CheckinStrip } from '@/components/child/checkin-status';
import { InfoEntry } from '@/components/child/info-entry';
import { MemberRow } from '@/components/child/member-row';
import { Page, TabHeader } from '@/components/child/page';
import { StaleInfo } from '@/components/child/stale-info';
import { Card, Icon, SectionTitle, SmallButton, TextLink, Txt } from '@/components/ui';
import { Colors, FontSize, Spacing } from '@/constants/theme';
import { useFamilySettings } from '@/hooks/use-family-settings';
import { useNow } from '@/hooks/use-now';
import { useStore } from '@/hooks/use-store';
import { useTitles } from '@/hooks/use-titles';
import { checkinStore, syncCheckins } from '@/lib/checkins';
import { useSession } from '@/lib/session';

/** Thẻ "Gia đình": người trong nhà, ghép máy, cách xưng hô, và lối vào Cài đặt. */
export default function FamilyTab() {
  const router = useRouter();
  const t = useTitles();
  const { member: self, members, refresh } = useSession();
  const [refreshing, setRefreshing] = useState(false);

  const settings = useFamilySettings();
  const checkins = useStore(checkinStore);
  const now = useNow();

  // Quay lại thẻ này (sau khi ghép máy, sửa người): tải lại để thấy trạng thái mới.
  useFocusEffect(
    useCallback(() => {
      refresh().catch(() => undefined);
      syncCheckins().catch(() => undefined);
    }, [refresh]),
  );

  const pull = () => {
    setRefreshing(true);
    refresh().finally(() => setRefreshing(false));
  };

  const openSettings = () => router.push('/child/settings');
  const parents = members.filter((m) => m.role === 'parent');
  const children = members.filter((m) => m.role === 'child');

  return (
    <Page
      tab
      refreshing={refreshing}
      onRefresh={pull}
      header={<TabHeader seed={29} title="Gia đình" right={<SmallButton label="Cài đặt" icon="settings" onPress={openSettings} />} />}>
      <Pressable accessibilityRole="button" onPress={openSettings}>
        <Card color={Colors.primarySoft}>
          <View style={styles.row}>
            <Icon name="settings" size={22} color={Colors.primary} />
            <Txt weight="bold" style={styles.flex}>
              Cài đặt
            </Txt>
            <Icon name="chevron" size={16} color={Colors.primary} />
          </View>
          <Txt size={FontSize.small} color={Colors.textMuted}>
            Giọng đọc, tốc độ và cỡ chữ trên máy của {t.parent}; giờ yên lặng; giọng của bạn; Telegram; dữ liệu.
          </Txt>
        </Card>
      </Pressable>

      {settings.checkin_enabled && parents.length > 0 && checkins && (
        <>
          <SectionTitle>Hỏi thăm 14 ngày qua</SectionTitle>
          <Card>
            <CheckinStrip t={t} list={checkins} now={now} />
          </Card>
        </>
      )}

      <StaleInfo />

      <SectionTitle>{`Thông tin để Hỏi Con trả lời ${t.parent}`}</SectionTitle>
      {parents.map((parent, index) => (
        <InfoEntry
          key={parent.id}
          icon="medical"
          seed={31 + index}
          title={parents.length > 1 ? `Hồ sơ của ${parent.display_name}` : `Hồ sơ của ${t.parent}`}
          why={`Bệnh, dị ứng, nơi khám quen… Hỏi Con trả lời ngay khi ${t.parent} hỏi, và hiện trên thẻ Thông tin để đưa người giúp.`}
          onPress={() => router.push({ pathname: '/child/profile/[memberId]', params: { memberId: parent.id } })}
        />
      ))}
      <InfoEntry
        icon="contacts"
        seed={37}
        title="Danh bạ tin cậy"
        why={`Bác sĩ, hàng xóm, họ hàng… ${t.Parent} hỏi số ai, Hỏi Con trả lời ngay kèm nút gọi to.`}
        onPress={() => router.push('/child/contacts')}
      />
      <InfoEntry
        icon="calendar"
        seed={41}
        title="Lịch hẹn"
        why={`Lịch khám, lấy thuốc… Máy ${t.parent} nhắc trước giờ, kể cả khi mất mạng.`}
        onPress={() => router.push('/child/appointments')}
      />

      <Card>
        <View style={styles.row}>
          <View style={styles.flex}>
            <Txt weight="bold">Cách xưng hô</Txt>
            <Txt size={FontSize.small} color={Colors.textMuted}>
              Hỏi Con gọi bố mẹ là “{t.parent}”, gọi bạn là “{t.child}”.
            </Txt>
          </View>
          <SmallButton label="Đổi" icon="edit" onPress={() => router.push('/child/titles')} />
        </View>
      </Card>

      <SectionTitle action={<TextLink label="+ Thêm người" onPress={() => router.push({ pathname: '/child/member/[id]', params: { id: 'new' } })} />}>
        Người trong gia đình
      </SectionTitle>
      {[...parents, ...children].map((member) => (
        <MemberRow
          key={member.id}
          member={member}
          isSelf={member.id === self?.id}
          onPair={() => router.push({ pathname: '/child/pair/[memberId]', params: { memberId: member.id } })}
          onEdit={() => router.push({ pathname: '/child/member/[id]', params: { id: member.id } })}
        />
      ))}
    </Page>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  flex: { flex: 1 },
});
