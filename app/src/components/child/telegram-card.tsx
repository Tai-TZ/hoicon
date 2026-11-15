import { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';

import { Card, Icon, SmallButton, Txt } from '@/components/ui';
import { Colors, FontSize, Spacing } from '@/constants/theme';
import { ApiError, errorMessage, linkTelegram } from '@/lib/api';

/** Liên kết Telegram (không bắt buộc) để nhận thêm cảnh báo Đỏ, phòng khi thông báo của app bị tắt. */
export function TelegramCard({ linked }: { linked: boolean }) {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const open = () => {
    setBusy(true);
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
      .finally(() => setBusy(false));
  };

  return (
    <Card>
      <View style={styles.row}>
        <Icon name="send" size={22} color={Colors.primary} />
        <Txt weight="bold" style={styles.flex}>
          Telegram
        </Txt>
      </View>
      <Txt size={FontSize.small} color={Colors.textMuted}>
        {linked
          ? 'Đã liên kết. Cảnh báo Đỏ cũng được gửi qua Telegram cho bạn.'
          : 'Không bắt buộc. Liên kết để nhận thêm cảnh báo qua Telegram, phòng khi thông báo của app bị tắt.'}
      </Txt>
      <SmallButton label={busy ? 'Đang mở…' : linked ? 'Liên kết lại' : 'Liên kết Telegram'} icon="link" disabled={busy} onPress={open} />
      {!!notice && (
        <Txt size={FontSize.small} color={Colors.textMuted}>
          {notice}
        </Txt>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  flex: { flex: 1 },
});
