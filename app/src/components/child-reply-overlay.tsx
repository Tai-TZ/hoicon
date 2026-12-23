import * as Haptics from 'expo-haptics';
import { useEffect, useEffectEvent, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SonAvatar } from '@/components/art/framed-avatar';
import { ScrollWithHint } from '@/components/scroll-with-hint';
import { BigButton, Card, Txt } from '@/components/ui';
import { VoiceLabel } from '@/components/voice-label';
import { Colors, FontSize, Spacing, Touch } from '@/constants/theme';
import { useIncomingReplies } from '@/hooks/use-incoming-replies';
import { useShortScreen } from '@/hooks/use-short-screen';
import { useStore } from '@/hooks/use-store';
import { useTitles } from '@/hooks/use-titles';
import { clock } from '@/lib/format';
import { childLabel } from '@/lib/honorific';
import { closeReply, openedReplyStore, openReplies, saveReplies } from '@/lib/recent-replies';
import { call, speak, type SpokenVoice, stopSpeaking } from '@/lib/speak';
import { replyUtterance } from '@/lib/utterances';
import type { Reply } from '@/types/api';

// Lời nhắn dài hơn chừng này thì chữ nhỏ lại một bậc để đỡ phải cuộn.
const LONG_TEXT = 90;

/**
 * Con vừa trả lời thì hiện thẻ nổi trên mọi màn hình của máy bố mẹ, rung và đọc to
 * (lời nhắn thoại thì phát giọng thật của con). Nhận câu mới qua `useIncomingReplies`.
 * Màn hình chính cũng mở thẻ này để bố mẹ xem lại lời nhắn.
 */
export function ChildReplyOverlay() {
  const queue = useStore(openedReplyStore);

  useIncomingReplies((replies, fresh) => {
    // Câu tới lúc app đang tắt đã lâu: chỉ hiện ở màn hình chính, không bật thẻ và không đọc to.
    void saveReplies(replies);
    if (!fresh.length) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    openReplies(fresh);
  });

  if (!queue.length) return null;
  return <ReplyCard key={queue[0].id} reply={queue[0]} waiting={queue.length - 1} />;
}

/** Một lời nhắn: chữ dài thì cuộn trong thẻ, các nút luôn nằm trong màn hình. */
function ReplyCard({ reply, waiting }: { reply: Reply; waiting: number }) {
  const insets = useSafeAreaInsets();
  const short = useShortScreen();
  const t = useTitles();
  const [voice, setVoice] = useState<SpokenVoice | null>(null);
  const phone = t.childPhone;

  const read = () => speak(replyUtterance(reply, t), { onVoice: setVoice });
  const readOnOpen = useEffectEvent(read);
  useEffect(() => {
    readOnOpen();
    return stopSpeaking;
  }, []);

  return (
    <View
      accessibilityViewIsModal
      style={[styles.backdrop, { paddingTop: insets.top + Spacing.three, paddingBottom: insets.bottom + Spacing.three }]}>
      <Card color={Colors.primarySoft} style={styles.card}>
        <View style={styles.head}>
          <SonAvatar size={short ? 64 : 96} mood="idle" />
          <Txt size={FontSize.parentLarge} weight="bold" color={Colors.primary} style={styles.headText}>
            {childLabel(t, reply.from_name)} nhắn lúc {clock(reply.at)}
          </Txt>
        </View>
        <ScrollWithHint fit contentStyle={styles.message}>
          <Txt size={!reply.text || reply.text.length > LONG_TEXT ? FontSize.parentLarge : 32} weight="bold">
            {reply.text ? `“${reply.text}”` : `Lời nhắn thoại của ${t.child}`}
          </Txt>
        </ScrollWithHint>
        <VoiceLabel voice={voice} t={t} />
        {waiting > 0 && (
          <Txt size={FontSize.sub} weight="semibold" color={Colors.primary} center>
            Còn {waiting} lời nhắn nữa
          </Txt>
        )}
        <BigButton label="Nghe lại" icon="speaker" height={Touch.parent} onPress={read} />
        <View style={styles.actions}>
          {phone && (
            <BigButton label={`Gọi ${t.child}`} icon="phone" tone="paper" height={Touch.parent} style={styles.action} onPress={() => call(phone)} />
          )}
          <BigButton label={waiting > 0 ? 'Xem tiếp' : 'Đóng'} tone="paper" height={Touch.parent} style={styles.action} onPress={closeReply} />
        </View>
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: Colors.overlay,
    justifyContent: 'center',
    paddingHorizontal: Spacing.three,
  },
  card: { flexShrink: 1, padding: Spacing.three, gap: Spacing.three },
  head: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  headText: { flex: 1 },
  message: { paddingBottom: 0 },
  actions: { flexDirection: 'row', gap: Spacing.two },
  action: { flex: 1 },
});
