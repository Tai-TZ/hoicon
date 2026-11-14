import { Linking, StyleSheet, View } from 'react-native';

import { Card, Icon, SmallButton, Txt } from '@/components/ui';
import { Colors, FontSize, Spacing } from '@/constants/theme';
import { useNotificationPermission } from '@/hooks/use-notification-permission';
import type { Titles } from '@/lib/honorific';

/**
 * Nhắc người con bật thông báo: không bật thì chỉ biết có cảnh báo khi đang mở app.
 * Ẩn khi đã bật.
 */
export function NotifyCard({ t }: { t: Titles }) {
  const { permission, request } = useNotificationPermission();
  if (permission === null || permission === 'granted') return null;

  const denied = permission === 'denied';
  return (
    <Card color={Colors.coralSoft}>
      <View style={styles.row}>
        <Icon name={denied ? 'bellOff' : 'bell'} size={26} color={Colors.text} />
        <Txt weight="bold" style={styles.text}>
          {denied ? 'Thông báo đang tắt' : 'Bật thông báo'}
        </Txt>
      </View>
      <Txt size={FontSize.small} color={Colors.textMuted}>
        {denied
          ? `Bạn sẽ không biết ngay khi ${t.parent} gặp tin lừa đảo. Mở Cài đặt, chọn Thông báo và bật lên.`
          : `Để máy kêu ngay khi ${t.parent} gặp tin lừa đảo hoặc cần ${t.child} xem giúp, kể cả khi đang không mở app.`}
      </Txt>
      <SmallButton
        label={denied ? 'Mở Cài đặt' : 'Bật thông báo'}
        icon="bell"
        tone="primary"
        onPress={() => {
          if (denied) Linking.openSettings().catch(() => undefined);
          else request().catch(() => undefined);
        }}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  text: { flex: 1 },
});
