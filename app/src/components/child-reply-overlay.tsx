import * as Haptics from 'expo-haptics';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SonAvatar } from '@/components/art/framed-avatar';
import { BigButton, Card, Txt } from '@/components/ui';
import { VoiceLabel } from '@/components/voice-label';
import { Colors, FontSize, Spacing, Touch } from '@/constants/theme';
import { useIncomingReplies } from '@/hooks/use-incoming-replies';
import { useTitles } from '@/hooks/use-titles';
import { childLabel } from '@/lib/honorific';
import { saveLastReply } from '@/lib/last-reply';
import { call, speak, type SpokenVoice, stopSpeaking } from '@/lib/speak';
import { replyUtterance } from '@/lib/utterances';
import type { Reply } from '@/types/api';

/**
 * Con vừa trả lời thì hiện thẻ nổi trên mọi màn hình của máy bố mẹ, rung và đọc to
 * (lời nhắn thoại thì phát giọng thật của con). Nhận câu mới qua `useIncomingReplies`.
 */
export function ChildReplyOverlay() {
  const insets = useSafeAreaInsets();
  const t = useTitles();
  const [reply, setReply] = useState<Reply | null>(null);
  const [voice, setVoice] = useState<SpokenVoice | null>(null);

  useIncomingReplies((replies, fresh) => {
    // Câu tới lúc app đang tắt đã lâu: chỉ hiện ở màn hình chính, không bật thẻ và không đọc to.
    saveLastReply(replies[replies.length - 1]);
    if (!fresh.length) return;
    const latest = fresh[fresh.length - 1];
    setReply(latest);
    setVoice(null);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    speak(replyUtterance(latest, t), { onVoice: setVoice });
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
        {reply.text ? (
          <Txt size={32} weight="bold">
            “{reply.text}”
          </Txt>
        ) : (
          <Txt size={FontSize.parentLarge} weight="bold">
            Lời nhắn thoại của {t.child}
          </Txt>
        )}
        <VoiceLabel voice={voice} t={t} />
        <BigButton label="Nghe lại" icon="speaker" height={84} onPress={() => speak(replyUtterance(reply, t), { onVoice: setVoice })} />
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
