import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';

import { Icon, Txt } from '@/components/ui';
import { Colors, FontSize, Radius, Spacing } from '@/constants/theme';
import { eventImageSource } from '@/lib/api';
import type { AskEvent } from '@/types/api';

/**
 * Ảnh bố mẹ đã gửi, tải kèm khoá đăng nhập. Chỉ giữ trong bộ nhớ (không lưu đĩa) vì là dữ liệu riêng tư.
 * Ảnh quá hạn lưu (30 ngày) hoặc tải lỗi thì hiện khung báo thay vì để trống.
 */
export function EventPhoto({
  event,
  height = 220,
  fit = 'cover',
  style,
}: {
  event: Pick<AskEvent, 'id' | 'image_url'>;
  height?: number;
  fit?: 'cover' | 'contain';
  style?: ViewStyle;
}) {
  const [failed, setFailed] = useState(false);
  const source = eventImageSource(event);
  if (!source) return null;
  return (
    <View style={[styles.frame, { height }, style]}>
      {failed ? (
        <View style={styles.missing}>
          <Icon name="photo" size={28} color={Colors.hint} />
          <Txt size={FontSize.small} color={Colors.textMuted} center>
            Không tải được ảnh. Ảnh chỉ được giữ 30 ngày.
          </Txt>
        </View>
      ) : (
        <Image
          source={source}
          style={styles.image}
          contentFit={fit}
          cachePolicy="memory"
          transition={150}
          accessibilityLabel="Ảnh đã gửi"
          onError={() => setFailed(true)}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    width: '100%',
    borderRadius: Radius.field,
    borderWidth: 1.5,
    borderColor: Colors.line,
    backgroundColor: Colors.surface,
    overflow: 'hidden',
  },
  image: { flex: 1 },
  missing: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.one, padding: Spacing.three },
});
