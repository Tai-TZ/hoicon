import * as Haptics from 'expo-haptics';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SonAvatar } from '@/components/son-avatar';
import { BigButton, Card, Txt } from '@/components/ui';
import { Colors, FontSize, Spacing, Touch } from '@/constants/theme';
import { useIncomingReplies } from '@/hooks/use-incoming-replies';
import { useTitles } from '@/hooks/use-titles';
import { childLabel } from '@/lib/honorific';
import { saveLastReply, spokenReply } from '@/lib/last-reply';
import { call, say, stopSpeaking } from '@/lib/speak';
import type { Reply } from '@/types/api';

/**
 * Con vừa trả lời thì hiện thẻ nổi trên mọi màn hình của máy bố mẹ, rung và đọc to.
 * Nhận câu mới qua `useIncomingReplies` (hỏi định kỳ + hỏi ngay khi có thông báo đẩy).
 */
export function ChildReplyOverlay() {
  const insets = useSafeAreaInsets();
  const t = useTitles();
  const [reply, setReply] = useState<Reply | null>(null);

  useIncomingReplies((replies, fresh) => {
    // Câu tới lúc app đang tắt đã lâu: chỉ hiện ở màn hình chính, không bật thẻ và không đọc to.
    saveLastReply(replies[replies.length - 1]);
    if (!fresh.length) return;
    setReply(fresh[fresh.length - 1]);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    say(fresh.map((r) => spokenReply(r, t)).join('. '));
  });

  if (!reply) return null;
  const phone = t.childPhone;

  return (
    <View style={[styles.backdrop, { paddingTop: insets.top + Spacing.four, paddingBottom: insets.bottom + Spacing.four }]}>
      <Card color={Colors.primarySoft} style={styles.card}>
        <View style={styles.head}>
          <SonAvatar size={96} mood="idle" />
          <Txt size={FontSize.parentLarge} weight="bold" color={Colors.primary} style={styles.headText}>
            {childLabel(t, reply.from_name)} vừa trả lời:
          </Txt>
        </View>
        <Txt size={32} weight="bold">
          “{reply.text}”
        </Txt>
        <BigButton label="Nghe lại" icon="speaker" height={84} onPress={() => say(spokenReply(reply, t))} />
        {phone && <BigButton label={`Gọi ${t.child}`} icon="phone" tone="paper" height={Touch.parent} onPress={() => call(phone)} />}
        <BigButton
          label="Đóng"
          tone="paper"
          height={72}
          onPress={() => {
            stopSpeaking();
            setReply(null);
          }}
        />
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: Colors.overlay,
    justifyContent: 'center',
    paddingHorizontal: Spacing.four,
  },
  card: { padding: Spacing.four, gap: Spacing.three },
  head: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  headText: { flex: 1 },
});
