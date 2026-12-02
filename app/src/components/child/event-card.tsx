import { Pressable, StyleSheet, View } from 'react-native';

import { QuickReplies } from '@/components/child/quick-replies';
import { EventPhoto } from '@/components/event-photo';
import { RiskBadge, SignalChips } from '@/components/risk-badge';
import { Card, Chip, Icon, TextLink, Txt } from '@/components/ui';
import { KIND_LABEL } from '@/constants/labels';
import { Colors, FontSize, RiskTheme, Spacing } from '@/constants/theme';
import { when } from '@/lib/format';
import { askerLabel, type Titles } from '@/lib/honorific';
import type { AskEvent } from '@/types/api';

/** Cảnh báo cần người con để ý: Đỏ, Vàng, hoặc máy chưa chắc và cần con xem. */
export function needsAttention(event: Pick<AskEvent, 'risk' | 'needs_review'>): boolean {
  return event.risk !== 'green' || event.needs_review;
}

/** Một câu hỏi của bố mẹ trong danh sách: bấm để xem đầy đủ; cảnh báo thì có nút trả lời nhanh. */
export function EventCard({
  event,
  t,
  sentText,
  replying,
  onOpen,
  onReply,
}: {
  event: AskEvent;
  t: Titles;
  sentText?: string;
  replying?: boolean;
  onOpen: () => void;
  onReply: (text: string) => void;
}) {
  const risk = RiskTheme[event.risk];
  const attention = needsAttention(event);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${risk.label}. ${event.title}. Bấm để xem`} onPress={onOpen}>
      {({ pressed }) => (
        <Card color={event.risk === 'green' ? Colors.surface : risk.soft} style={pressed ? styles.pressed : undefined}>
          <View style={styles.head}>
            <RiskBadge risk={event.risk} />
            {event.needs_review && <Chip label={`Cần ${t.child} xem`} icon="eye" />}
            {!!event.claimed_by && <Chip label={`${event.claimed_by} nhận`} icon="check" />}
            <Txt size={FontSize.small} color={Colors.textMuted} style={styles.meta} numberOfLines={1}>
              {KIND_LABEL[event.kind] ?? 'Câu hỏi'} · {when(event.created_at)}
            </Txt>
          </View>
          <Txt size={FontSize.sub} weight="bold" color={risk.text}>
            {event.title}
          </Txt>
          {!!event.question_text && (
            <Txt color={Colors.textMuted} numberOfLines={2}>
              {askerLabel(event.asked_by, t)} hỏi: “{event.question_text}”
            </Txt>
          )}
          {!!event.image_url && <EventPhoto event={event} height={160} />}
          <Txt numberOfLines={3}>{event.alert_summary || event.answer}</Txt>
          <SignalChips signals={event.signals} />
          <View style={styles.foot}>
            <Txt size={FontSize.small} color={Colors.textMuted}>
              {event.seen_at ? `Đã xem${event.seen_by ? ` · ${event.seen_by}` : ''}` : 'Chưa ai xem'}
            </Txt>
            <View style={styles.more}>
              <Txt size={FontSize.small} weight="semibold" color={Colors.primary}>
                Xem chi tiết
              </Txt>
              <Icon name="chevron" size={14} color={Colors.primary} />
            </View>
          </View>
          {attention && <QuickReplies event={event} t={t} sentText={sentText} disabled={replying} onSend={onReply} />}
          {attention && !sentText && (
            <TextLink label="Nhắn bằng giọng, hoặc lưu thành lời dặn ›" size={FontSize.small} onPress={onOpen} />
          )}
        </Card>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.9 },
  head: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: Spacing.two },
  meta: { flexShrink: 1 },
  foot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  more: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one },
});
