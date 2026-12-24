import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback } from 'react';
import { StyleSheet, View } from 'react-native';

import { DutySettings } from '@/components/child/duty-settings';
import { ExportButton } from '@/components/child/export-button';
import { NotifyCard } from '@/components/child/notify-card';
import { Page } from '@/components/child/page';
import { ParentDeviceSettings } from '@/components/child/parent-device-settings';
import { MyNotificationSettings } from '@/components/child/my-notifications';
import { TelegramCard } from '@/components/child/telegram-card';
import { VoiceProfileCard } from '@/components/child/voice-profile-card';
import { VoiceSettings } from '@/components/child/voice-settings';
import { SectionHeading } from '@/components/art/section-heading';
import { Card, SmallButton, TextLink } from '@/components/ui';
import { Colors, Spacing } from '@/constants/theme';
import { useTitles } from '@/hooks/use-titles';
import { confirm } from '@/lib/confirm';
import { useSession } from '@/lib/session';
import { signOutThisDevice } from '@/lib/sign-out-device';

/**
 * Cài đặt của người con: máy của bố mẹ (đổi từ xa), thông báo và giọng của mình, Telegram, dữ liệu.
 * Bố mẹ không có màn hình cài đặt.
 */
export default function SettingsScreen() {
  const router = useRouter();
  const t = useTitles();
  const { member: self, members, refresh, signOut } = useSession();

  // Lấy cài đặt mới nhất (có thể vừa đổi trên máy của người con khác).
  useFocusEffect(
    useCallback(() => {
      refresh().catch(() => undefined);
    }, [refresh]),
  );

  const leaveDevice = async () => {
    const ok = await confirm({
      title: 'Đăng xuất máy này?',
      message: 'Máy này sẽ không nhận cảnh báo nữa. Gia đình và máy của người khác không bị ảnh hưởng.',
      confirmLabel: 'Đăng xuất',
      destructive: true,
    });
    if (ok) await signOutThisDevice(signOut);
  };

  return (
    <Page>
      <SectionHeading icon="voice" seed={3} title={`Giọng đọc trên máy của ${t.parent}`} />
      <VoiceSettings t={t} selfId={self?.id ?? null} />

      {members.filter((m) => m.role === 'child').length > 1 && (
        <>
          <SectionHeading icon="family" seed={7} title="Phân công giữa các con" />
          <DutySettings t={t} />
        </>
      )}

      <SectionHeading icon="textSize" seed={5} title={`Máy của ${t.parent}`} />
      <ParentDeviceSettings t={t} />

      <SectionHeading icon="mic" seed={9} title="Giọng của tôi" />
      <VoiceProfileCard t={t} />

      <SectionHeading icon="bell" seed={13} title="Thông báo của tôi" />
      <NotifyCard t={t} />
      <MyNotificationSettings t={t} />

      <SectionHeading icon="send" seed={17} title="Nhận cảnh báo" />
      <TelegramCard linked={!!self?.telegram_linked} />

      <SectionHeading icon="lock" seed={23} title="Dữ liệu" />
      <Card>
        <SmallButton label="Hỏi Con giữ dữ liệu thế nào" icon="lock" onPress={() => router.push('/privacy')} />
        <ExportButton />
        <SmallButton label="Đăng xuất máy này" icon="logout" onPress={() => void leaveDevice()} />
      </Card>
      <View style={styles.danger}>
        <TextLink label="Xoá cả gia đình và mọi dữ liệu" color={Colors.dangerText} center onPress={() => router.push('/child/delete-family')} />
      </View>
    </Page>
  );
}

const styles = StyleSheet.create({
  danger: { alignItems: 'center', marginTop: Spacing.two },
});
