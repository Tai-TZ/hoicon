import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';

import { MemberRow } from '@/components/child/member-row';
import { Page, TabHeader } from '@/components/child/page';
import { Card, Icon, SectionTitle, SmallButton, TextLink, Txt } from '@/components/ui';
import { Colors, FontSize, Spacing } from '@/constants/theme';
import { useTitles } from '@/hooks/use-titles';
import { ApiError, errorMessage, linkTelegram } from '@/lib/api';
import { confirm } from '@/lib/confirm';
import { useSession } from '@/lib/session';
import { signOutThisDevice } from '@/lib/sign-out-device';

/** Thẻ "Gia đình": người trong nhà, ghép máy, cách xưng hô, Telegram, quyền riêng tư, rời và xoá gia đình. */
export default function FamilyTab() {
  const router = useRouter();
  const t = useTitles();
  const { member: self, members, refresh, signOut } = useSession();
  const [refreshing, setRefreshing] = useState(false);
  const [telegramBusy, setTelegramBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // Quay lại thẻ này (sau khi ghép máy, sửa người): tải lại để thấy trạng thái mới.
  useFocusEffect(
    useCallback(() => {
      refresh().catch(() => undefined);
    }, [refresh]),
  );

  const pull = () => {
    setRefreshing(true);
    refresh().finally(() => setRefreshing(false));
  };

  const openTelegram = () => {
    setTelegramBusy(true);
    setNotice(null);
    linkTelegram()
      .then(({ url }) => Linking.openURL(url))
      .catch((e: unknown) =>
        setNotice(
          e instanceof ApiError && e.kind === 'unavailable'
            ? 'Máy chủ chưa bật Telegram. Bạn vẫn nhận cảnh báo trong app.'
            : errorMessage(e, 'Chưa mở được Telegram.'),
        ),
      )
      .finally(() => setTelegramBusy(false));
  };

  const leaveDevice = async () => {
    const ok = await confirm({
      title: 'Đăng xuất máy này?',
      message: 'Máy này sẽ không nhận cảnh báo nữa. Gia đình và máy của người khác không bị ảnh hưởng.',
      confirmLabel: 'Đăng xuất',
      destructive: true,
    });
    if (ok) await signOutThisDevice(signOut);
  };

  const parents = members.filter((m) => m.role === 'parent');
  const children = members.filter((m) => m.role === 'child');

  return (
    <Page tab refreshing={refreshing} onRefresh={pull} header={<TabHeader title="Gia đình" />}>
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

      <SectionTitle>Nhận cảnh báo</SectionTitle>
      <Card>
        <View style={styles.row}>
          <Icon name="send" size={22} color={Colors.primary} />
          <Txt weight="bold" style={styles.flex}>
            Telegram
          </Txt>
        </View>
        <Txt size={FontSize.small} color={Colors.textMuted}>
          {self?.telegram_linked
            ? 'Đã liên kết. Cảnh báo Đỏ cũng được gửi qua Telegram cho bạn.'
            : 'Không bắt buộc. Liên kết để nhận thêm cảnh báo qua Telegram, phòng khi thông báo của app bị tắt.'}
        </Txt>
        <SmallButton
          label={telegramBusy ? 'Đang mở…' : self?.telegram_linked ? 'Liên kết lại' : 'Liên kết Telegram'}
          icon="link"
          disabled={telegramBusy}
          onPress={openTelegram}
        />
        {!!notice && (
          <Txt size={FontSize.small} color={Colors.textMuted}>
            {notice}
          </Txt>
        )}
      </Card>

      <SectionTitle>Dữ liệu</SectionTitle>
      <Card>
        <SmallButton label="Hỏi Con giữ dữ liệu thế nào" icon="lock" onPress={() => router.push('/privacy')} />
        <SmallButton label="Đăng xuất máy này" icon="logout" onPress={() => void leaveDevice()} />
      </Card>
      <View style={styles.danger}>
        <TextLink label="Xoá cả gia đình và mọi dữ liệu" color={Colors.dangerText} center onPress={() => router.push('/child/delete-family')} />
      </View>
    </Page>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  flex: { flex: 1 },
  danger: { alignItems: 'center', marginTop: Spacing.three },
});
