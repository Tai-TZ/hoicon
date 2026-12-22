import { StyleSheet, View } from 'react-native';

import { BigButton, Icon, Txt } from '@/components/ui';
import { Colors, FontSize, Spacing, Touch } from '@/constants/theme';
import type { Titles } from '@/lib/honorific';
import { quickReplies } from '@/lib/quick-replies';
import type { AskEvent } from '@/types/api';

/** Câu trả lời một chạm; đã trả lời thì hiện câu đã gửi thay cho các nút. */
export function QuickReplies({
  event,
  t,
  sentText,
  disabled,
  onSend,
}: {
  event: Pick<AskEvent, 'kind' | 'risk' | 'image_url'>;
  t: Titles;
  sentText?: string;
  disabled?: boolean;
  onSend: (text: string) => void;
}) {
  if (sentText) {
    return (
      <View style={styles.sent}>
        <View style={styles.row}>
          <Icon name="checkCircle" size={20} color={Colors.primary} />
          <Txt weight="bold" color={Colors.primary} style={styles.flex}>
            Đã gửi cho {t.parent}: “{sentText}”
          </Txt>
        </View>
        <Txt size={FontSize.small} color={Colors.textMuted}>
          Máy của {t.parent} sẽ hiện to và đọc câu này.
        </Txt>
      </View>
    );
  }
  return (
    <View style={styles.list}>
      {quickReplies(event, t).map((text, index) => (
        <BigButton
          key={text}
          label={text}
          tone={index === 0 ? 'primary' : 'paper'}
          height={Touch.child + 4}
          fontSize={FontSize.body}
          disabled={disabled}
          onPress={() => onSend(text)}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: Spacing.two, marginTop: Spacing.one },
  sent: { gap: Spacing.half, marginTop: Spacing.one },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  flex: { flex: 1 },
});
